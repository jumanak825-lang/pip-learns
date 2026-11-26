import { beforeEach, describe, expect, it } from 'vitest'
import { addError, MAX_REMOTE_PER_SESSION, resetErrors } from './errorLog'

describe('errorLog', () => {
  beforeEach(() => resetErrors())
  it('sends a repeated message once per minute', () => {
    expect(addError('boom', 'exam', 0)).toBe(true)
    expect(addError('boom', 'exam', 30_000)).toBe(false)
    expect(addError('boom', 'exam', 61_000)).toBe(true)
  })
  it('caps remote sends per session', () => {
    let sent = 0
    for (let i = 0; i < 40; i++) if (addError(`e${i}`, 'x', i)) sent++
    expect(sent).toBe(MAX_REMOTE_PER_SESSION)
  })
})
