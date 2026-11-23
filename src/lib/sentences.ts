// Split a lesson into sentences with their character ranges, so the tutor can point at one
// ("sentence 3") and the editor can select exactly that text.

export interface Sentence {
  text: string
  start: number
  end: number
}

export function splitSentences(lesson: string): Sentence[] {
  const out: Sentence[] = []
  // A sentence ends at . ! ? (plus closing quotes) followed by space, or at a line break.
  const re = /[^.!?\n]+(?:[.!?]+["'”’)]*|(?=\n)|$)/g
  for (const m of lesson.matchAll(re)) {
    const raw = m[0]
    const lead = raw.length - raw.trimStart().length
    const text = raw.trim()
    if (!text) continue
    const start = (m.index ?? 0) + lead
    out.push({ text, start, end: start + text.length })
  }
  return out
}

export function numberedSentences(lesson: string): string {
  return splitSentences(lesson)
    .map((s, i) => `${i + 1}. ${s.text}`)
    .join('\n')
}
