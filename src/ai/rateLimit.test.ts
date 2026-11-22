import { describe, expect, it } from 'vitest'
import { rateLimitDelay } from './rateLimit'

describe('rateLimitDelay', () => {
  it('reads "retry in Ns" from a per-minute 429', () => {
    const msg = '[429 ] You exceeded your current quota ... Generate content requests per minute limit exceeded on Free Tier. Please retry in 35.74s.'
    expect(rateLimitDelay(new Error(msg))).toBe(36_240)
  })
  it('falls back to 20s when no delay is given', () => {
    expect(rateLimitDelay(new Error('RESOURCE_EXHAUSTED'))).toBe(20_500)
  })
  it('caps very long waits', () => {
    expect(rateLimitDelay(new Error('429 retry in 400s'))).toBe(65_500)
  })
  it('does not wait on a daily quota', () => {
    expect(rateLimitDelay(new Error('429 Quota exceeded: requests per day'))).toBeNull()
  })
  it('ignores other errors', () => {
    expect(rateLimitDelay(new Error('Unexpected token in JSON'))).toBeNull()
  })
})
