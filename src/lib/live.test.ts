import { describe, expect, it, vi } from 'vitest'

vi.mock('../firebase', () => ({ fb: () => ({}), firebaseConfig: {} }))
const { nickname, rankPlayers } = await import('./live')

const p = (uid: string, best: number, attempts: number, online = true) => ({ uid, name: uid, online, best, last: best, attempts, total: 12 })

describe('rankPlayers', () => {
  it('orders by best score, then fewer exams, then online, then name', () => {
    const r = rankPlayers([p('d', -1, 0), p('a', 9, 3), p('b', 9, 1), p('c', 11, 4), p('e', -1, 0, false), p('f', 9, 1, false)])
    expect(r.map((x) => x.uid)).toEqual(['c', 'b', 'f', 'a', 'd', 'e'])
  })
})

describe('nickname', () => {
  it('is stable per uid and contains no part of the uid', () => {
    const uid = 'Xy7Qp2LmA9'
    expect(nickname(uid)).toBe(nickname(uid))
    expect(nickname(uid)).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/)
    const many = new Set(Array.from({ length: 200 }, (_, i) => nickname(`user-${i}`)))
    expect(many.size).toBeGreaterThan(60)
  })
})
