import { describe, expect, it } from 'vitest'
import { numberedSentences, splitSentences } from './sentences'

describe('splitSentences', () => {
  it('splits on end marks and line breaks and keeps exact ranges', () => {
    const lesson = 'Things float if they are light.  Heavy things sink!\nA ship is heavy\nWhy? Air.'
    const s = splitSentences(lesson)
    expect(s.map((x) => x.text)).toEqual(['Things float if they are light.', 'Heavy things sink!', 'A ship is heavy', 'Why?', 'Air.'])
    for (const x of s) expect(lesson.slice(x.start, x.end)).toBe(x.text)
  })

  it('handles text with no end mark and empty input', () => {
    expect(splitSentences('no end mark here').map((x) => x.text)).toEqual(['no end mark here'])
    expect(splitSentences('   ')).toEqual([])
  })

  it('numbers sentences from 1', () => {
    expect(numberedSentences('One. Two.')).toBe('1. One.\n2. Two.')
  })
})
