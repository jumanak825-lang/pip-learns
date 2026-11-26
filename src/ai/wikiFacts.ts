// Free fact check for packs built from a link: the free-plan stand-in for Google Search grounding
// (which needs the Blaze plan). Looks the topic up on Wikipedia's public API (no key, CORS open)
// and hands the intro text to the exam model as reference facts. Flag `wiki_facts`.
import type { SourceLink } from './syllabus'

export interface WikiFacts {
  text: string
  sources: SourceLink[]
}

const API = 'https://en.wikipedia.org/w/api.php'
/** Keep the prompt small: about 1,500 characters per article. */
const MAX_CHARS = 1500

async function getJson(params: Record<string, string>, signal: AbortSignal): Promise<unknown> {
  const u = new URL(API)
  for (const [k, v] of Object.entries({ ...params, format: 'json', origin: '*' })) u.searchParams.set(k, v)
  const r = await fetch(u, { signal })
  if (!r.ok) throw new Error(`wikipedia ${r.status}`)
  return r.json()
}

interface SearchReply { query?: { search?: { pageid: number; title: string }[] } }
interface ExtractReply { query?: { pages?: Record<string, { pageid: number; title: string; extract?: string }> } }

/** Builds the reference block. Returns null on any failure: packs still build without it. */
export async function wikiFacts(topic: string, maxArticles = 2, timeoutMs = 6000): Promise<WikiFacts | null> {
  const q = topic.trim().slice(0, 120)
  if (!q) return null
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const found = (await getJson({ action: 'query', list: 'search', srsearch: q, srlimit: String(maxArticles) }, ctl.signal)) as SearchReply
    const hits = found.query?.search ?? []
    if (hits.length === 0) return null
    const pages = (await getJson(
      { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', pageids: hits.map((h) => h.pageid).join('|') },
      ctl.signal,
    )) as ExtractReply
    const byId = pages.query?.pages ?? {}
    const parts: string[] = []
    const sources: SourceLink[] = []
    for (const h of hits) {
      const extract = byId[String(h.pageid)]?.extract?.trim()
      if (!extract) continue
      parts.push(`[${h.title}] ${extract.slice(0, MAX_CHARS)}`)
      sources.push({ uri: `https://en.wikipedia.org/?curid=${h.pageid}`, title: `Wikipedia: ${h.title}` })
    }
    if (parts.length === 0) return null
    return { text: parts.join('\n\n'), sources }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** The block added to the pack prompt. */
export function wikiBlock(f: WikiFacts): string {
  return `

Reference facts from Wikipedia, only to check that answer keys are correct. The source above still decides what to ask:
"""${f.text}"""`
}
