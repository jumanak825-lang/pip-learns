// Pure helpers shared by the API and the daily jobs. Kept in step with the web app:
// misconception tags (src/ai/scoring.ts) and the forgetting curve (src/lib/progress.ts).

const CHOICES = ['A', 'B', 'C', 'D']

/** Misconception tags of one attempt's wrong answers (one count per tag per attempt). */
export function attemptTags(questions, answers) {
  const byId = new Map((questions ?? []).map((q) => [q.id, q]))
  const tags = new Set()
  for (const a of answers ?? []) {
    if (a.correct) continue
    const q = byId.get(a.qid)
    if (!q) continue
    const idx = CHOICES.indexOf(a.answer)
    tags.add(idx < 0 ? 'not-covered' : q.tags?.[idx] || 'other')
  }
  return [...tags].map((t) => String(t).replace(/[^a-z0-9-]/gi, '-').slice(0, 60)).slice(0, 12)
}

/** Top misconceptions, biggest first, ignoring the catch-all bucket. */
export function topTags(stats, n = 5) {
  return Object.entries(stats ?? {})
    .filter(([k, v]) => k !== 'other' && typeof v === 'number' && v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
}

/** ISO week key like 2026-W48: one report per pack per week. */
export function weekKey(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const year = t.getUTCFullYear()
  const week = Math.ceil(((t.getTime() - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}

// ---------- Pip forgets (same curve as src/lib/progress.ts) ----------

const DAY = 86_400_000
export const FORGETTING = 0.5
export const stabilityDays = (m) => (m.passes <= 0 ? 1 : 2 ** m.passes)
export function memoryStrength(m, now) {
  const days = Math.max(0, (now - m.last) / DAY)
  return Math.max(0, Math.min(1, m.best * Math.exp(-days / stabilityDays(m))))
}

/**
 * The topic to remind a user about today, or null. A topic qualifies when Pip is forgetting it and
 * we have not reminded since the last exam on it (one reminder per fade, at most one push a day).
 */
export function reminderFor(progress, reminded, now, lastPushAt = 0) {
  if (now - lastPushAt < 20 * 3_600_000) return null
  const topics = Object.entries(progress?.topics ?? {})
    .map(([packId, m]) => ({ packId, m, strength: memoryStrength(m, now) }))
    .filter(({ packId, m, strength }) => strength < FORGETTING && (reminded?.[packId] ?? 0) < m.last)
    .sort((a, b) => a.strength - b.strength)
  return topics[0] ?? null
}

// ---------- Grouping similar explanations ----------

/** Cosine distance between two vectors (0 = same direction). */
export function cosineDistance(a, b) {
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  if (!na || !nb) return 1
  return 1 - dot / Math.sqrt(na * nb)
}

/**
 * Greedy grouping: take the first unassigned item, ask `nearest` for its neighbours within the
 * threshold, and make them one group. `nearest(item)` returns ids (Firestore findNearest in the
 * server; a plain scan in tests).
 */
/** The mistakes a lesson led Pip into (sorted tags); '' means Pip made none. */
export const ideaKey = (item) => [...new Set(item.tags ?? [])].sort().join('|')

/** Same idea: the lessons led Pip into exactly the same mistakes (or both into none). */
export const sameIdea = (a, b) => ideaKey(a) === ideaKey(b)

export async function groupBy(items, nearest, same = () => true) {
  const left = new Map(items.map((it) => [it.id, it]))
  const groups = []
  for (const it of items) {
    if (!left.has(it.id)) continue
    // Close in meaning AND the same mistakes: a right and a wrong lesson never share a group.
    const ids = (await nearest(it)).filter((id) => left.has(id) && same(it, left.get(id)))
    if (!ids.includes(it.id)) ids.unshift(it.id)
    const members = ids.map((id) => left.get(id))
    for (const id of ids) left.delete(id)
    groups.push(members)
  }
  return groups.sort((a, b) => b.length - a.length)
}
