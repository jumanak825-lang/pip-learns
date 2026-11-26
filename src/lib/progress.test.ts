import { describe, expect, it } from 'vitest'
import { award, currentStreak, dayKey, EMPTY_PROGRESS, recordExam, type ExamEvent } from './progress'

const ev = (o: Partial<ExamEvent> = {}): ExamEvent => ({ score: 3, total: 12, prevScore: null, attemptNo: 1, fixedTags: 0, allOnDevice: false, ...o })

describe('streaks', () => {
  it('counts consecutive teaching days, keeps the same day, resets after a gap', () => {
    let p = recordExam(EMPTY_PROGRESS, ev(), '2026-11-26').next
    expect(p.streak).toBe(1)
    p = recordExam(p, ev(), '2026-11-26').next
    expect(p.streak).toBe(1)
    p = recordExam(p, ev(), '2026-11-27').next
    p = recordExam(p, ev(), '2026-11-28').next
    expect(p.streak).toBe(3)
    p = recordExam(p, ev(), '2026-12-01').next
    expect(p.streak).toBe(1)
    expect(p.bestStreak).toBe(3)
  })
  it('crosses month and year ends', () => {
    let p = recordExam(EMPTY_PROGRESS, ev(), '2026-12-31').next
    p = recordExam(p, ev(), '2027-01-01').next
    expect(p.streak).toBe(2)
  })
  it('shows a broken streak as 0 until the next exam', () => {
    const p = recordExam(EMPTY_PROGRESS, ev(), '2026-11-20').next
    expect(currentStreak(p, '2026-11-21')).toBe(1)
    expect(currentStreak(p, '2026-11-23')).toBe(0)
  })
  it('uses the local calendar day', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
})

describe('badges', () => {
  it('earns each badge once, only when its rule holds', () => {
    const a = recordExam(EMPTY_PROGRESS, ev({ score: 2 }), '2026-11-26')
    expect(a.earned).toEqual(['first-lesson'])
    const b = recordExam(a.next, ev({ score: 9, prevScore: 2, attemptNo: 3, fixedTags: 2, allOnDevice: true }), '2026-11-26')
    expect(b.earned.sort()).toEqual(['comeback', 'myth-buster', 'never-give-up', 'on-device', 'pip-passed'])
    const c = recordExam(b.next, ev({ score: 12, prevScore: 9 }), '2026-11-27')
    expect(c.earned).toEqual(['perfect'])
    expect(c.next.badges.filter((x) => x === 'pip-passed')).toHaveLength(1)
    expect(c.next.passes).toBe(2)
  })
  it('awards one-off badges once and ignores unknown ids', () => {
    const a = award(EMPTY_PROGRESS, 'own-notes')
    expect(a.earned).toEqual(['own-notes'])
    expect(award(a.next, 'own-notes').earned).toEqual([])
    expect(award(EMPTY_PROGRESS, 'made-up').earned).toEqual([])
  })
})

describe('Pip forgets', async () => {
  const { memoryStrength, rememberTopic, fadingTopics, stabilityDays, FORGETTING } = await import('./progress')
  const DAY = 86_400_000
  const t0 = Date.UTC(2026, 10, 26)
  it('fades over days, slower after each pass', () => {
    const once = rememberTopic(EMPTY_PROGRESS, { packId: 'p', topic: 'T', share: 1, passed: true }, t0)
    const m1 = once.topics!.p!
    expect(stabilityDays(m1)).toBe(2)
    expect(memoryStrength(m1, t0)).toBe(1)
    expect(memoryStrength(m1, t0 + 2 * DAY)).toBeCloseTo(Math.exp(-1), 5)
    const twice = rememberTopic(once, { packId: 'p', topic: 'T', share: 1, passed: true }, t0 + 2 * DAY)
    const m2 = twice.topics!.p!
    expect(m2.passes).toBe(2)
    expect(memoryStrength(m2, t0 + 4 * DAY)).toBeGreaterThan(memoryStrength(m1, t0 + 2 * DAY))
  })
  it('a failed lesson fades fast and starts weak', () => {
    const p = rememberTopic(EMPTY_PROGRESS, { packId: 'q', topic: 'Q', share: 0.4, passed: false }, t0)
    expect(memoryStrength(p.topics!.q!, t0)).toBeCloseTo(0.4)
    expect(memoryStrength(p.topics!.q!, t0 + DAY)).toBeLessThan(FORGETTING)
  })
  it('lists the weakest topic first', () => {
    let p = rememberTopic(EMPTY_PROGRESS, { packId: 'a', topic: 'A', share: 1, passed: true }, t0)
    p = rememberTopic(p, { packId: 'b', topic: 'B', share: 0.5, passed: false }, t0)
    expect(fadingTopics(p, t0 + DAY).map((x) => x.packId)).toEqual(['b', 'a'])
  })
})

