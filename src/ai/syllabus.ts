// Build a class pack from a source: ONLY_IN_CLOUD.
// - Syllabus link: URL context reads the page. Flag `syllabus_link`.
//   Optional Google Search grounding checks facts (flag `search_grounding`, needs a paid plan).
//   Google requires showing the Search suggestions it returns.
// - PDF: sent inline as a document part. Flag `pdf_packs`.
import type { Part } from 'firebase/ai'
import { InferenceMode, lastJson, runCall, runModel } from './client'
import { buildExamPrompt, examSchema, examZod } from './prompts'
import { finishExam } from './buildExam'
import type { Question } from './scoring'
import { rcBool, rcNumber, rcString } from '../config/remote'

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

function sourcePrompt(topic: string, count: number, url: string | null, pdf: PdfInput | null, search = false, notes: string | null = null): string {
  const where = [url && `the page at ${url}`, pdf && `the attached PDF "${pdf.name}"`, notes && 'the NOTES below']
    .filter(Boolean)
    .join(' and ')
  return `${buildExamPrompt(topic, count)}
- Base every question on ${where}. Cover its main ideas, in the order it teaches them.
- Build questions on what is specific to this source: its own examples, results, cases and rules.
  Ask why something happened, what the source's rule predicts for a new case, or which result matches
  which idea. Never ask about setting details that do not matter for understanding (room numbers,
  dates, temperatures of the room, who was in which group). Every answer must follow from the source.
- Only ask about ideas the source explains.${search ? ' Use Google Search only to double-check facts.' : ''}${
    notes ? `

NOTES:
"""
${notes.trim().slice(0, MAX_NOTES)}
"""` : ''
  }`
}

/** Pasted notes are capped so one request stays small. */
export const MAX_NOTES = 30_000

const JSON_TAIL = `
Reply with one JSON object and nothing else:
{"questions":[{"stem":"...","options":["...","...","...","..."],"correct":0,"tags":["","tag-a","tag-b","tag-c"]}]}`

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
      [sourcePrompt(topic, count, null, pdf, false, notes), ...pdfPart],
      examZod,
    )
    return { questions: await finishExam(topic, data.questions), sources: [], searchHtml: null }
  }

  // Link: URL context reads the page. Google Search grounding (flag `search_grounding`) also
  // checks facts, but needs a paid plan, so if it fails the build retries with the link alone.
  // Tools cannot be combined with a response schema: the JSON comes back as text, checked with zod.
  const withSearch = rcBool('search_grounding')
  const run = (search: boolean) =>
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
      [sourcePrompt(topic, count, url, pdf, search, notes) + JSON_TAIL, ...pdfPart],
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
        return { exam, sources: sources.slice(0, 6), searchHtml: meta?.searchEntryPoint?.renderedContent ?? null }
      },
    )
  let data
  try {
    data = (await run(withSearch)).data
  } catch (e) {
    if (!withSearch) throw e
    console.warn('[pip] search grounding failed, using the link alone', String(e))
    data = (await run(false)).data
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
