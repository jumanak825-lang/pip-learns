import { describe, expect, it } from 'vitest'
import {
  balanceAnswers,
  filterProbe,
  groupByMisconception,
  isCorrect,
  majorityVote,
  scoreExam,
  survivesProbe,
  type ExamAnswer,
  type Question,
} from './scoring'

const q = (id: string, correct = 0): Question => ({
  id,
  stem: `Q ${id}`,
  options: ['a', 'b', 'c', 'd'],
  correct,
  tags: ['', 'heavier-falls-faster', 'air-irrelevant', 'mass-is-weight'],
})

const ans = (qid: string, answer: ExamAnswer['answer'], correct: boolean): ExamAnswer => ({
  qid,
  answer,
  correct,
  reason: '',
  votes: 3,
  inferenceSource: 'ON_DEVICE',
})

describe('majorityVote', () => {
  it('picks the strict majority', () => {
    expect(majorityVote(['A', 'A', 'B'])).toEqual({ answer: 'A', votes: 2, total: 3 })
  })
  it('returns unsure with no majority', () => {
    expect(majorityVote(['A', 'B', 'C']).answer).toBe('unsure')
  })
  it('returns unsure on an even split', () => {
    expect(majorityVote(['A', 'A', 'B', 'B']).answer).toBe('unsure')
  })
  it('handles empty input', () => {
    expect(majorityVote([]).answer).toBe('unsure')
  })
  it('can vote unsure as the winner', () => {
    expect(majorityVote(['unsure', 'unsure', 'A']).answer).toBe('unsure')
  })
})

describe('probe filtering', () => {
  it('keeps questions Nano misses at least 2 of 3 times', () => {
    expect(survivesProbe(q('1'), ['B', 'unsure', 'A'])).toBe(true)
    expect(survivesProbe(q('1'), ['A', 'A', 'B'])).toBe(false)
    expect(survivesProbe(q('1'), ['unsure', 'unsure', 'unsure'])).toBe(true)
  })
  it('filters a list and treats missing samples as known', () => {
    const qs = [q('1'), q('2'), q('3')]
    const kept = filterProbe(qs, { '1': ['B', 'B', 'A'], '2': ['A', 'A', 'A'] })
    expect(kept.map((x) => x.id)).toEqual(['1'])
  })
})

describe('scoring', () => {
  it('scores only correct answers; unsure is wrong', () => {
    const question = q('1', 2)
    expect(isCorrect(question, 'C')).toBe(true)
    expect(isCorrect(question, 'unsure')).toBe(false)
    expect(scoreExam([ans('1', 'C', true), ans('2', 'A', false)])).toBe(1)
  })
  it('groups wrong answers by misconception, largest first', () => {
    const qs = [q('1'), q('2'), q('3'), q('4')]
    const groups = groupByMisconception(qs, [
      ans('1', 'B', false),
      ans('2', 'B', false),
      ans('3', 'unsure', false),
      ans('4', 'A', true),
    ])
    expect(groups.map((g) => [g.tag, g.questions.length])).toEqual([
      ['heavier-falls-faster', 2],
      ['not-covered', 1],
    ])
  })
})

describe('balanceAnswers', () => {
  const base = Array.from({ length: 12 }, (_, i) => ({
    stem: `q${i}`,
    options: [`right${i}`, `w1-${i}`, `w2-${i}`, `w3-${i}`] as [string, string, string, string],
    correct: 0,
    tags: ['', 'tag-a', 'tag-b', 'tag-c'] as [string, string, string, string],
  }))
  let seed = 7
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const out = balanceAnswers(base, rand)

  it('spreads the right answer evenly over A to D', () => {
    expect([0, 1, 2, 3].map((i) => out.filter((q) => q.correct === i).length)).toEqual([3, 3, 3, 3])
  })
  it('keeps the right option text at the new correct index', () => {
    out.forEach((q, i) => expect(q.options[q.correct]).toBe(`right${i}`))
  })
  it('moves tags with their options', () => {
    out.forEach((q, i) => {
      expect(q.tags[q.correct]).toBe('')
      const origin = base[i]!
      q.options.forEach((o, j) => expect(q.tags[j]).toBe(origin.tags[origin.options.indexOf(o)]))
    })
  })
})
