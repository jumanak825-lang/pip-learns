// Clips posted by the Pip Chrome extension's bridge script (extension/bridge.js).

export interface Clip {
  id: string
  text: string
  url: string
  title: string
}

const MAX_CLIP = 2000

/** Accept only well-formed clips from the bridge. Text is plain and capped. */
export function parseClips(data: unknown): Clip[] | null {
  if (!data || typeof data !== 'object') return null
  const d = data as { type?: unknown; clips?: unknown }
  if (d.type !== 'pip-ext-clips' || !Array.isArray(d.clips)) return null
  const out: Clip[] = []
  for (const c of d.clips.slice(0, 20)) {
    if (!c || typeof c !== 'object') continue
    const { id, text, url, title } = c as Record<string, unknown>
    if (typeof id !== 'string' || typeof text !== 'string' || !text.trim()) continue
    out.push({
      id: id.slice(0, 64),
      text: text.trim().slice(0, MAX_CLIP),
      url: typeof url === 'string' ? url.slice(0, 500) : '',
      title: typeof title === 'string' ? title.slice(0, 120) : '',
    })
  }
  return out
}
