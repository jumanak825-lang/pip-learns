// Streaks and badges: pure rules, no storage. A teaching day is a day with at least one exam.
// Badges reward the behaviours that make Pip work: re-teaching, fixing mix-ups, using your own notes.

export interface Progress {
  streak: number
  bestStreak: number
  /** local calendar day (YYYY-MM-DD) of the last exam */
  lastDay: string | null
  exams: number
  passes: number
  badges: string[]
  /** Pip forgets: one entry per topic taught, keyed by pack id */
  topics?: Record<string, TopicMemory>
}

export interface TopicMemory {
  topic: string
  /** epoch ms of the last exam on this topic */
  last: number
  /** how many times Pip passed this topic (each pass makes the memory last longer) */
  passes: number
  /** best score share on this topic, 0..1 */
  best: number
}

export const EMPTY_PROGRESS: Progress = { streak: 0, bestStreak: 0, lastDay: null, exams: 0, passes: 0, badges: [] }

export interface BadgeInfo {
  id: string
  name: string
  /** what earned it, in one line */
  how: string
  icon: 'sprout' | 'trophy' | 'rocket' | 'repeat' | 'bug' | 'notebook' | 'cpu' | 'flame' | 'users' | 'star'
}

export const BADGES: BadgeInfo[] = [
  { id: 'first-lesson', name: 'First lesson', how: 'Gave Pip its first exam', icon: 'sprout' },
  { id: 'pip-passed', name: 'Pip passed', how: 'Pip scored 75% or more', icon: 'trophy' },
  { id: 'perfect', name: 'Perfect lesson', how: 'Pip got every question right', icon: 'star' },
  { id: 'comeback', name: 'Comeback', how: 'Raised Pip’s score by 4 or more in one re-teach', icon: 'rocket' },
  { id: 'never-give-up', name: 'Never give up', how: 'Re-taught the same topic 3 times', icon: 'repeat' },
  { id: 'myth-buster', name: 'Myth buster', how: 'Fixed a mix-up that tripped Pip last time', icon: 'bug' },
  { id: 'own-notes', name: 'Own notes', how: 'Taught from your own notes, a PDF or a photo', icon: 'notebook' },
  { id: 'on-device', name: 'Pocket teacher', how: 'Pip took a whole exam on your device', icon: 'cpu' },
  { id: 'streak-3', name: '3-day streak', how: 'Taught Pip 3 days in a row', icon: 'flame' },
  { id: 'streak-7', name: '7-day streak', how: 'Taught Pip 7 days in a row', icon: 'flame' },
  { id: 'team-player', name: 'Team player', how: 'Joined a Live Teach-off', icon: 'users' },
  { id: 'viva', name: 'Viva passed', how: 'Answered the Professor out loud and passed', icon: 'star' },
]

export const badgeInfo = (id: string): BadgeInfo | undefined => BADGES.find((b) => b.id === id)

export const PASS_SHARE = 0.75

/** Local calendar day, so a streak follows the learner's own midnight. */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function daysBetween(a: string, b: string): number {
  const [ya, ma, da] = a.split('-').map(Number)
  const [yb, mb, db] = b.split('-').map(Number)
  return Math.round((Date.UTC(yb!, mb! - 1, db!) - Date.UTC(ya!, ma! - 1, da!)) / 86_400_000)
}

/** The streak as it stands today: it breaks if the last teaching day was before yesterday. */
export function currentStreak(p: Progress, today: string): number {
  if (!p.lastDay) return 0
  return daysBetween(p.lastDay, today) <= 1 ? p.streak : 0
}

export interface ExamEvent {
  score: number
  total: number
  /** score of the previous attempt on this topic, if any */
  prevScore: number | null
  /** attempts on this topic including this one */
  attemptNo: number
  /** misconception tags Pip fell for last attempt that it no longer falls for */
  fixedTags: number
  /** every answer came from the on-device model */
  allOnDevice: boolean
}

/** Apply one finished exam. Returns the new progress and the badges earned just now. */
export function recordExam(p: Progress, e: ExamEvent, today: string): { next: Progress; earned: string[] } {
  const gap = p.lastDay ? daysBetween(p.lastDay, today) : null
  const streak = gap === 0 ? Math.max(1, p.streak) : gap === 1 ? p.streak + 1 : 1
  const passed = e.total > 0 && e.score / e.total >= PASS_SHARE
  const next: Progress = {
    streak,
    bestStreak: Math.max(p.bestStreak, streak),
    lastDay: today,
    exams: p.exams + 1,
    passes: p.passes + (passed ? 1 : 0),
    badges: [...p.badges],
  }
  const want: [string, boolean][] = [
    ['first-lesson', true],
    ['pip-passed', passed],
    ['perfect', e.total > 0 && e.score === e.total],
    ['comeback', e.prevScore !== null && e.score - e.prevScore >= 4],
    ['never-give-up', e.attemptNo >= 3],
    ['myth-buster', e.fixedTags > 0],
    ['on-device', e.allOnDevice],
    ['streak-3', streak >= 3],
    ['streak-7', streak >= 7],
  ]
  const earned = want.filter(([id, ok]) => ok && !next.badges.includes(id)).map(([id]) => id)
  next.badges.push(...earned)
  return { next, earned }
}

/** Award a one-off badge (own notes, team player). */
export function award(p: Progress, id: string): { next: Progress; earned: string[] } {
  if (p.badges.includes(id) || !badgeInfo(id)) return { next: p, earned: [] }
  return { next: { ...p, badges: [...p.badges, id] }, earned: [id] }
}

// ---------- Pip forgets (forgetting curve) ----------

const DAY = 86_400_000

/**
 * How long a memory lasts before it fades to about a third (days). Spaced repetition: one day
 * before Pip has passed, then 2, 4, 8, 16 ... days after each pass.
 */
export function stabilityDays(m: Pick<TopicMemory, 'passes'>): number {
  return m.passes <= 0 ? 1 : 2 ** m.passes
}

/** Share of the lesson Pip still remembers, 0..1: best score times an exponential decay. */
export function memoryStrength(m: TopicMemory, now: number): number {
  const days = Math.max(0, (now - m.last) / DAY)
  return Math.max(0, Math.min(1, m.best * Math.exp(-days / stabilityDays(m))))
}

/** Below this, Pip is "forgetting" and the topic screen suggests re-teaching. */
export const FORGETTING = 0.5

export function rememberTopic(
  p: Progress,
  t: { packId: string; topic: string; share: number; passed: boolean },
  now: number,
): Progress {
  const prev = p.topics?.[t.packId]
  const next: TopicMemory = {
    topic: t.topic,
    last: now,
    passes: (prev?.passes ?? 0) + (t.passed ? 1 : 0),
    // A new exam replaces the old strength (a weaker re-teach shows a weaker memory).
    best: Math.max(0, Math.min(1, t.share)),
  }
  return { ...p, topics: { ...(p.topics ?? {}), [t.packId]: next } }
}

/** Topics Pip is forgetting, weakest first. */
export function fadingTopics(p: Progress, now: number): { packId: string; m: TopicMemory; strength: number }[] {
  return Object.entries(p.topics ?? {})
    .map(([packId, m]) => ({ packId, m, strength: memoryStrength(m, now) }))
    .sort((a, b) => a.strength - b.strength)
}
