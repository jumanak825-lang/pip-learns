import { describe, expect, it } from 'vitest'
import { attemptTags, topTags, weekKey } from './tags'

describe('attemptTags', () => {
  const qs = [
    { id: 'q1', tags: ['', 'heavy-sinks', 'air-magic', 'size-matters'] },
    { id: 'q2', tags: ['heavy-sinks', '', 'x', 'y'] },
  ]
  it('maps wrong letters to tags, unsure to not-covered, dedupes, skips correct answers', () => {
    expect(
      attemptTags(qs, [
        { qid: 'q1', answer: 'B', correct: false },
        { qid: 'q2', answer: 'A', correct: false },
        { qid: 'q1', answer: 'unsure', correct: false },
        { qid: 'q2', answer: 'B', correct: true },
        { qid: 'zz', answer: 'C', correct: false },
      ]).sort(),
    ).toEqual(['heavy-sinks', 'not-covered'])
  })
})

describe('topTags', () => {
  it('sorts by count and drops other', () => {
    expect(topTags({ a: 2, other: 9, b: 5, c: 0 })).toEqual([['b', 5], ['a', 2]])
  })
})

describe('weekKey', () => {
  it('uses ISO weeks', () => {
    expect(weekKey(new Date('2026-11-23T10:00:00Z'))).toBe('2026-W48')
    expect(weekKey(new Date('2027-01-01T10:00:00Z'))).toBe('2026-W53')
  })
})
