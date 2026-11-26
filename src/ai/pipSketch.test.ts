import { describe, expect, it } from 'vitest'
import { tidySketch } from './pipSketch'

const shape = (o: Partial<Parameters<typeof tidySketch>[0]['shapes'][number]>) => ({
  kind: 'circle' as const, x: 50, y: 50, x2: 0, y2: 0, size: 8, color: 'ink' as const, label: '', ...o,
})

describe('tidySketch', () => {
  it('keeps shapes on the canvas and sizes sane', () => {
    const s = tidySketch({ title: ' Boats float ', shapes: [shape({ x: -20, y: 400, size: 90 })] })
    expect(s.title).toBe('Boats float')
    expect(s.shapes[0]).toMatchObject({ x: 2, y: 98, size: 22 })
  })
  it('normalises boxes and drops empty labels and zero-length arrows', () => {
    const s = tidySketch({
      title: 't',
      shapes: [
        shape({ kind: 'box', x: 80, y: 70, x2: 20, y2: 10 }),
        shape({ kind: 'label', label: '   ' }),
        shape({ kind: 'arrow', x: 10, y: 10, x2: 10, y2: 10 }),
      ],
    })
    expect(s.shapes).toHaveLength(1)
    expect(s.shapes[0]).toMatchObject({ kind: 'box', x: 20, y: 10, x2: 80, y2: 70 })
  })
  it('caps the number of shapes', () => {
    const s = tidySketch({ title: 't', shapes: Array.from({ length: 30 }, () => shape({})) })
    expect(s.shapes.length).toBeLessThanOrEqual(14)
  })
})

describe('tidySketch labels', () => {
  it('moves long labels inside the canvas', () => {
    const s = tidySketch({ title: 't', shapes: [shape({ kind: 'label', x: 5, size: 5, label: 'Clay ball sank fast' })] })
    const l = s.shapes[0]!
    expect(l.x - (l.label.length * l.size * 0.55) / 2).toBeGreaterThanOrEqual(2)
  })
})
