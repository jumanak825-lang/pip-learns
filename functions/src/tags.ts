// Pure helpers shared by the functions. Kept in step with src/ai/scoring.ts in the web app.

export interface PackQuestion {
  id: string
  tags: string[]
}

export interface AttemptAnswer {
  qid: string
  answer: string
  correct: boolean
}

const CHOICES = ['A', 'B', 'C', 'D']

/** Misconception tags of one attempt's wrong answers (one count per tag per attempt). */
export function attemptTags(questions: PackQuestion[], answers: AttemptAnswer[]): string[] {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const tags = new Set<string>()
  for (const a of answers) {
    if (a.correct) continue
    const q = byId.get(a.qid)
    if (!q) continue
    const idx = CHOICES.indexOf(a.answer)
    tags.add(idx < 0 ? 'not-covered' : q.tags[idx] || 'other')
  }
  // Firestore field names: keep them simple and bounded.
  return [...tags].map((t) => t.replace(/[^a-z0-9-]/gi, '-').slice(0, 60)).slice(0, 12)
}

/** Top misconceptions, biggest first, ignoring the catch-all bucket. */
export function topTags(stats: Record<string, number>, n = 5): [string, number][] {
  return Object.entries(stats)
    .filter(([k, v]) => k !== 'other' && typeof v === 'number' && v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
}

/** ISO week key like 2026-W48, used for one report per pack per week. */
export function weekKey(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const year = t.getUTCFullYear()
  const week = Math.ceil(((t.getTime() - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}
