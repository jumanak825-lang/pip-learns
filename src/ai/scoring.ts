// Pure logic for Pip: majority vote, probe filtering, exam scoring, misconception grouping.
// No model calls here, so everything is unit tested in scoring.test.ts.

export const CHOICES = ['A', 'B', 'C', 'D'] as const
export type Choice = (typeof CHOICES)[number]
export type PipAnswer = Choice | 'unsure'

export interface Question {
  id: string
  stem: string
  options: [string, string, string, string]
  /** index 0..3 of the correct option */
  correct: number
  /** misconception tag per option; the correct option's tag is "" */
  tags: [string, string, string, string]
}

export function indexToChoice(i: number): Choice {
  const c = CHOICES[i]
  if (!c) throw new Error(`Bad option index ${i}`)
  return c
}

export function choiceToIndex(c: PipAnswer): number {
  return c === 'unsure' ? -1 : CHOICES.indexOf(c)
}

export interface VoteResult {
  answer: PipAnswer
  /** how many samples agreed with the winner */
  votes: number
  total: number
}

/**
 * Majority vote over samples. A winner needs a strict majority (more than half).
 * With no majority Pip is "unsure", which is scored as wrong.
 */
export function majorityVote(samples: PipAnswer[]): VoteResult {
  const total = samples.length
  if (total === 0) return { answer: 'unsure', votes: 0, total }
  const counts = new Map<PipAnswer, number>()
  for (const s of samples) counts.set(s, (counts.get(s) ?? 0) + 1)
  let best: PipAnswer = 'unsure'
  let bestN = 0
  for (const [k, n] of counts) {
    if (n > bestN) {
      best = k
      bestN = n
    }
  }
  if (bestN * 2 <= total) return { answer: 'unsure', votes: bestN, total }
  return { answer: best, votes: bestN, total }
}

/**
 * Ignorance probe filter. A question "survives" (Nano does not already know it)
 * when Nano is wrong or unsure in at least `minMisses` of its samples.
 */
export function survivesProbe(q: Question, samples: PipAnswer[], minMisses = 2): boolean {
  const right = indexToChoice(q.correct)
  const misses = samples.filter((s) => s !== right).length
  return misses >= minMisses
}

export function filterProbe(
  questions: Question[],
  samplesById: Record<string, PipAnswer[]>,
  minMisses = 2,
): Question[] {
  return questions.filter((q) => survivesProbe(q, samplesById[q.id] ?? [], minMisses))
}

/**
 * Models often put the right answer in the same slot. Move each correct option to a balanced
 * position (each of A to D used equally across the exam) and shuffle the wrong options.
 * Tags move with their options. `rand` is injectable for tests.
 */
export function balanceAnswers<Q extends Omit<Question, 'id'>>(questions: Q[], rand: () => number = Math.random): Q[] {
  const shuffle = <T,>(a: T[]): T[] => {
    const b = [...a]
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1))
      ;[b[i], b[j]] = [b[j]!, b[i]!]
    }
    return b
  }
  let slots: number[] = []
  return questions.map((q) => {
    if (slots.length === 0) slots = shuffle([0, 1, 2, 3])
    const target = slots.pop()!
    const wrong = shuffle([0, 1, 2, 3].filter((i) => i !== q.correct))
    const order = [...wrong]
    order.splice(target, 0, q.correct)
    return {
      ...q,
      options: order.map((i) => q.options[i]!) as Question['options'],
      tags: order.map((i) => q.tags[i]!) as Question['tags'],
      correct: target,
    }
  })
}

/** Pick the exam: first N survivors, in a stable order so retries are comparable. */
export function pickExam(survivors: Question[], n: number): Question[] {
  return survivors.slice(0, n)
}

/** Smallest exam worth taking. */
export const MIN_EXAM = 4

/**
 * Build the exam from the pre-test. Strict survivors (missed in at least `minMisses` tries) come
 * first. If there are too few, add questions Pip missed at least once, hardest first, and report
 * how many were added so the UI can say so. Questions Pip got right every time are never used.
 */
export function examFromProbe(
  questions: Question[],
  samplesById: Record<string, PipAnswer[]>,
  n: number,
  minMisses = 2,
): { exam: Question[]; partlyKnown: number } {
  const misses = (q: Question) => (samplesById[q.id] ?? []).filter((a) => a !== indexToChoice(q.correct)).length
  const strict = questions.filter((q) => misses(q) >= minMisses)
  if (strict.length >= Math.min(n, MIN_EXAM * 2)) return { exam: strict.slice(0, n), partlyKnown: 0 }
  const extra = questions
    .filter((q) => misses(q) >= 1 && misses(q) < minMisses)
    .sort((a, b) => misses(b) - misses(a))
    .slice(0, Math.max(0, n - strict.length))
  return { exam: [...strict, ...extra].slice(0, n), partlyKnown: extra.length }
}

export interface ExamAnswer {
  qid: string
  answer: PipAnswer
  correct: boolean
  reason: string
  votes: number
  inferenceSource: 'ON_DEVICE' | 'IN_CLOUD' | 'UNKNOWN'
}

export function isCorrect(q: Question, a: PipAnswer): boolean {
  return a !== 'unsure' && choiceToIndex(a) === q.correct
}

export function scoreExam(answers: ExamAnswer[]): number {
  return answers.filter((a) => a.correct).length
}

export interface MisconceptionGroup {
  tag: string
  questions: { q: Question; a: ExamAnswer }[]
}

/**
 * Group wrong answers by the misconception tag of the option Pip picked.
 * "unsure" answers mean the lesson did not cover it: grouped as "not-covered".
 * Largest group first.
 */
export function groupByMisconception(questions: Question[], answers: ExamAnswer[]): MisconceptionGroup[] {
  const byId = new Map(questions.map((q) => [q.id, q]))
  const groups = new Map<string, MisconceptionGroup>()
  for (const a of answers) {
    if (a.correct) continue
    const q = byId.get(a.qid)
    if (!q) continue
    const idx = choiceToIndex(a.answer)
    const tag = idx < 0 ? 'not-covered' : q.tags[idx] || 'other'
    const g = groups.get(tag) ?? { tag, questions: [] }
    g.questions.push({ q, a })
    groups.set(tag, g)
  }
  return [...groups.values()].sort((x, y) => y.questions.length - x.questions.length)
}

export function humanTag(tag: string): string {
  if (tag === 'not-covered') return 'Not in your lesson'
  if (tag === 'other') return 'Other mix-ups'
  const s = tag.replace(/[-_]+/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}
