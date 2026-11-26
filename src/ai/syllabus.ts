// Build a class pack from a source: ONLY_IN_CLOUD.
// - Syllabus link: URL context reads the page. Flag `syllabus_link`.
//   Facts are checked against Wikipedia for free (flag `wiki_facts`, src/ai/wikiFacts.ts), or with
//   Google Search grounding (flag `search_grounding`, needs the Blaze plan).
//   Google requires showing the Search suggestions it returns.
// - PDF: sent inline as a document part. Flag `pdf_packs`.
import type { Part } from 'firebase/ai'
import { InferenceMode, lastJson, runCall, runModel } from './client'
import { examSchema, examZod, MAX_NOTES, SOURCE_JSON_TAIL, sourcePrompt } from './prompts'
import { finishExam } from './buildExam'
import type { Question } from './scoring'
import { rcBool, rcNumber, rcString } from '../config/remote'
import { wikiBlock, wikiFacts, type WikiFacts } from './wikiFacts'

export { MAX_NOTES }

export interface SourceLink {
  uri: string
  title: string
}

export interface PackFromSource {
  questions: Question[]
  sources: SourceLink[]
  /** Google Search suggestions (HTML) that must be shown when grounding was used */
  searchHtml: string | null
}

export interface PdfInput {
  name: string
  /** base64 without the data: prefix */
  data: string
}

/** 15 MB is the inline request limit; keep PDFs well under it. */
export const MAX_PDF_BYTES = 10 * 1024 * 1024

export function isHttpUrl(s: string): boolean {
  try {
    const u = new URL(s.trim())
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

export async function buildPackFromSource(
  topic: string,
  src: { url?: string; pdf?: PdfInput; notes?: string },
  count = rcNumber('questions_to_build'),
): Promise<PackFromSource> {
  const url = src.url && isHttpUrl(src.url) ? src.url.trim() : null
  const pdf = src.pdf ?? null
  const notes = src.notes?.trim() || null
  if (!url && !pdf && !notes) throw new Error('No source given')
  const pdfPart: Part[] = pdf ? [{ type: 'inlineData', inlineData: { mimeType: 'application/pdf', data: pdf.data } }] : []

  if (!url) {
    // PDF or notes only: no tools needed, so the response schema keeps the JSON strict.
    const { data } = await runCall(
      'syllabus',
      {
        key: 'pack_source',
        mode: InferenceMode.ONLY_IN_CLOUD,
        cloudModel: rcString('cloud_model_exam'),
        schema: examSchema,
        mime: 'application/json',
        thinkingBudget: rcNumber('thinking_budget_exam'),
      },
      [sourcePrompt(topic, count, { url: null, pdfName: pdf?.name ?? null, notes, search: false }), ...pdfPart],
      examZod,
    )
    return { questions: await finishExam(topic, data.questions), sources: [], searchHtml: null }
  }

  // Link: URL context reads the page. Google Search grounding (flag `search_grounding`) also
  // checks facts, but needs a paid plan, so if it fails the build retries with the link alone.
  // Tools cannot be combined with a response schema: the JSON comes back as text, checked with zod.
  // Free plan: Wikipedia reference facts stand in for Search grounding (flag `wiki_facts`).
  const withSearch = rcBool('search_grounding')
  const wikiFor = async (): Promise<WikiFacts | null> => (rcBool('wiki_facts') ? wikiFacts(topic) : null)
  const run = (search: boolean, wiki: WikiFacts | null = null) =>
    runModel(
      'syllabus',
      {
        key: search ? 'pack_link_search' : 'pack_link',
        mode: InferenceMode.ONLY_IN_CLOUD,
        cloudModel: rcString('cloud_model_exam'),
        mime: 'text/plain',
        thinkingBudget: rcNumber('thinking_budget_exam'),
        tools: search ? [{ urlContext: {} }, { googleSearch: {} }] : [{ urlContext: {} }],
      },
      [sourcePrompt(topic, count, { url, pdfName: pdf?.name ?? null, notes, search }) + (wiki ? wikiBlock(wiki) : '') + SOURCE_JSON_TAIL, ...pdfPart],
      (res) => {
        const exam = examZod.parse(lastJson(res.text()))
        const meta = res.candidates?.[0]?.groundingMetadata
        const seen = new Set<string>([url])
        const sources: SourceLink[] = [{ uri: url, title: 'Your link' }]
        for (const c of meta?.groundingChunks ?? []) {
          const uri = c.web?.uri
          if (!uri || seen.has(uri)) continue
          seen.add(uri)
          sources.push({ uri, title: c.web?.title || c.web?.domain || uri })
        }
        for (const w of wiki?.sources ?? []) if (!seen.has(w.uri)) sources.push(w)
        return { exam, sources: sources.slice(0, 6), searchHtml: meta?.searchEntryPoint?.renderedContent ?? null }
      },
    )
  let data
  try {
    data = (await run(withSearch, withSearch ? null : await wikiFor())).data
  } catch (e) {
    if (!withSearch) throw e
    console.warn('[pip] search grounding failed, using the link and Wikipedia facts', String(e))
    data = (await run(false, await wikiFor())).data
  }
  return { questions: await finishExam(topic, data.exam.questions), sources: data.sources, searchHtml: data.searchHtml }
}

export function readPdf(file: File): Promise<PdfInput> {
  return new Promise((resolve, reject) => {
    if (file.type !== 'application/pdf') return reject(new Error('Please choose a PDF file.'))
    if (file.size > MAX_PDF_BYTES) return reject(new Error('That PDF is over 10 MB. Try a shorter one.'))
    const r = new FileReader()
    r.onload = () => resolve({ name: file.name, data: String(r.result).split(',')[1] ?? '' })
    r.onerror = () => reject(new Error('Could not read that file.'))
    r.readAsDataURL(file)
  })
}
