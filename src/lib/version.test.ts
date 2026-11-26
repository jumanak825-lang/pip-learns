import { describe, expect, it } from 'vitest'
import { compareVersions, isOutdated } from './version'

describe('versions', () => {
  it('compares numerically, not as text', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBe(1)
    expect(compareVersions('1.0', '1.0.0')).toBe(0)
    expect(compareVersions('v0.3.0', '0.3.1')).toBe(-1)
  })
  it('flags clients older than minimum_version only', () => {
    expect(isOutdated('0.3.0', '0.4.0')).toBe(true)
    expect(isOutdated('0.3.0', '0.3.0')).toBe(false)
    expect(isOutdated('0.3.0', '')).toBe(false)
  })
})
