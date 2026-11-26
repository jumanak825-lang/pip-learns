import { describe, expect, it, vi } from 'vitest'
vi.mock('../firebase', () => ({ fb: () => ({}), track: () => {}, traced: (_n: string, f: () => unknown) => f(), reportError: () => {}, isConfigured: false }))
const { localPiiCheck } = await import('./moderate')

describe('localPiiCheck', () => {
  it('catches emails, phone numbers, links and handles', () => {
    expect(localPiiCheck('Mail me at sam.lee@example.com')).toMatch(/email/)
    expect(localPiiCheck('Call +91 98765 43210 for help')).toMatch(/phone/)
    expect(localPiiCheck('See https://example.com/notes')).toMatch(/links/)
    expect(localPiiCheck('Follow me @floatqueen')).toMatch(/handles/)
  })
  it('lets normal lessons through, including numbers from the lesson', () => {
    expect(localPiiCheck('The 40 g clay boat held 23 marbles. Salt water at 1.03 g per mL is denser.')).toBeNull()
  })
})
