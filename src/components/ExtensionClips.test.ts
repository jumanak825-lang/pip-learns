import { describe, expect, it } from 'vitest'
import { parseClips } from './ExtensionClips'

describe('parseClips', () => {
  it('ignores other messages', () => {
    expect(parseClips({ type: 'other', clips: [] })).toBeNull()
    expect(parseClips('pip-ext-clips')).toBeNull()
  })
  it('keeps only well-formed clips and caps text', () => {
    const got = parseClips({ type: 'pip-ext-clips', clips: [{ id: 'a', text: 'x'.repeat(5000) }, { id: 1, text: 'bad' }, { id: 'b', text: '  ' }, null] })
    expect(got).toHaveLength(1)
    expect(got![0]!.text).toHaveLength(2000)
  })
})
