import { describe, expect, it, vi } from 'vitest'
vi.mock('../firebase', () => ({ fb: () => ({}), track: () => {}, traced: (_n: string, f: () => unknown) => f(), reportError: () => {}, isConfigured: false }))
const { vivaPassed } = await import('./viva')

describe('viva verdicts', () => {
  it('needs two solid answers and none missing', () => {
    expect(vivaPassed(['solid', 'solid', 'partly'])).toBe(true)
    expect(vivaPassed(['solid', 'solid', 'missing'])).toBe(false)
    expect(vivaPassed(['solid', 'partly', 'partly'])).toBe(false)
  })
})
