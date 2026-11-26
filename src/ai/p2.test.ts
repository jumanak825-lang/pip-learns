import { describe, expect, it, vi } from 'vitest'

// The AI modules import Firebase; these tests only touch pure helpers, so stub the SDK wiring.
vi.mock('../firebase', () => ({ fb: () => ({}), track: () => {}, traced: (_n: string, f: () => unknown) => f(), isConfigured: false }))

const { readMarks } = await import('./tutorTools')
const { isNumeric } = await import('./verifyKeys')
const { lastJson } = await import('./client')

describe('readMarks (tutor function calls)', () => {
  it('keeps valid highlights in range, drops duplicates, converts to 0-based, sorts', () => {
    const m = readMarks(
      [
        { name: 'highlightSentence', args: { sentence: 3, why: 'Says heavy things sink.' } },
        { name: 'highlightSentence', args: { sentence: 3, why: 'dup' } },
        { name: 'highlightSentence', args: { sentence: 9, why: 'out of range' } },
        { name: 'highlightSentence', args: { sentence: 1, why: 'Vague about density.' } },
        { name: 'addPractice', args: { stem: 'Which floats?', options: ['a', 'b', 'c', 'd'], correct: 2, explain: 'Because.' } },
        { name: 'addPractice', args: { stem: 'Second one', options: ['a', 'b', 'c', 'd'], correct: 0, explain: 'x.' } },
      ],
      4,
    )
    expect(m.highlights).toEqual([
      { sentence: 0, why: 'Vague about density.' },
      { sentence: 2, why: 'Says heavy things sink.' },
    ])
    expect(m.practice).toHaveLength(1)
  })

  it('throws when nothing usable came back, so the call is retried', () => {
    expect(() => readMarks(undefined, 3)).toThrow()
    expect(() => readMarks([{ name: 'addPractice', args: { stem: 'x', options: ['a'], correct: 9, explain: '' } }], 3)).toThrow()
  })
})

describe('isNumeric', () => {
  it('needs numbers in the stem and at least two options', () => {
    expect(isNumeric({ stem: 'A 2 kg block has volume 4 L. Density?', options: ['0.5 kg/L', '2 kg/L', '8 kg/L', 'Floats'] })).toBe(true)
    expect(isNumeric({ stem: 'Why do ships float?', options: ['1 reason', 'Air', 'Shape', 'Steel'] })).toBe(false)
    expect(isNumeric({ stem: 'Which of 3 is true?', options: ['Air', 'Shape', 'Steel', '2'] })).toBe(false)
  })
})

describe('lastJson', () => {
  it('reads the last fenced block or trailing object after tool output', () => {
    expect(lastJson('ran code\n```json\n{"checks":[{"n":1,"answer":"B"}]}\n```')).toEqual({ checks: [{ n: 1, answer: 'B' }] })
    expect(lastJson('x = {1: 2}\nprint(x)\nDone. {"checks":[]}')).toEqual({ checks: [] })
    expect(() => lastJson('no json')).toThrow()
  })
})

const { toFriendly } = await import('./client')

describe('toFriendly', () => {
  const url = 'AI: Error fetching from https://firebasevertexai.googleapis.com/v1beta/projects/p/models/m:generateContent:'
  it('does not call every cloud error a rate limit (generateContent contains "rate")', () => {
    expect(toFriendly(new Error(`${url} [500 ] Internal error`)).friendly).toBe('Pip got confused by that one. Please try again.')
  })
  it('maps App Check, rate limits and offline', () => {
    expect(toFriendly(new Error('FirebaseError: AppCheck: 400 error. Attempts allowed again after 00m:01s (appCheck/initial-throttle).')).friendly).toMatch(/verify itself/)
    expect(toFriendly(new Error(`${url} [429 ] You exceeded your current quota`)).friendly).toMatch(/short break/)
    expect(toFriendly(new Error('TypeError: Failed to fetch')).friendly).toMatch(/offline/)
  })
})

const { partialReason } = await import('./pipExam')

describe('partialReason (streamed exam reason)', () => {
  it('reads the reason while the JSON is still arriving', () => {
    expect(partialReason('{"answer":"B","rea')).toBe('')
    expect(partialReason('{"answer":"B","reason":"You said hea')).toBe('You said hea')
    expect(partialReason(String.raw`{"answer":"B","reason":"You said \"heavy\" things sink.\nSo`)).toBe('You said "heavy" things sink. So')
    expect(partialReason(String.raw`{"answer":"B","reason":"Cut at a slash \ `.trimEnd())).toBe('Cut at a slash ')
    expect(partialReason('{"answer":"B","reason":"Done."}')).toBe('Done.')
  })
})

describe('withDeviceTimeout', () => {
  it('turns a hung on-device call into an error, leaves cloud calls alone', async () => {
    const { withDeviceTimeout, InferenceMode } = await import('./client')
    vi.useFakeTimers()
    const hung = new Promise<string>(() => undefined)
    const p = withDeviceTimeout(InferenceMode.ONLY_ON_DEVICE, hung)
    const check = expect(p).rejects.toThrow(/timed out/)
    await vi.advanceTimersByTimeAsync(46_000)
    await check
    const cloud = withDeviceTimeout(InferenceMode.ONLY_IN_CLOUD, Promise.resolve('ok'))
    await expect(cloud).resolves.toBe('ok')
    vi.useRealTimers()
  })
})
