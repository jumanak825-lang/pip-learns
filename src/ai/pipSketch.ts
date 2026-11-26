// Pip's sketch: PREFER_IN_CLOUD. The text model describes the picture in Pip's head as shapes on a
// 100 x 100 canvas; the app draws them as SVG. Free-plan stand-in for an image model.
// Offline it falls back to Nano, which gives a simpler sketch. Flag `pip_sketch`.
import { InferenceMode, runCall, type CallResult } from './client'
import { MAX_SHAPES, pipSketchPrompt, pipSketchSchema, pipSketchZod } from './prompts'
import { rcString } from '../config/remote'
import type { z } from 'zod'

export type SketchShape = z.infer<typeof pipSketchZod>['shapes'][number]
export interface Sketch {
  title: string
  shapes: SketchShape[]
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Keep shapes on the canvas, at sane sizes, with short labels, so any reply draws cleanly. */
export function tidySketch(raw: z.infer<typeof pipSketchZod>): Sketch {
  const shapes = raw.shapes.slice(0, MAX_SHAPES).map((s) => {
    const x = clamp(s.x, 2, 98)
    const y = clamp(s.y, 2, 98)
    const x2 = clamp(s.x2, 2, 98)
    const y2 = clamp(s.y2, 2, 98)
    const label = s.label.trim().slice(0, 40)
    if (s.kind === 'circle') return { ...s, x, y, x2: 0, y2: 0, size: clamp(s.size || 8, 3, 22), label }
    if (s.kind === 'label') {
      const size = clamp(s.size || 4, 2.5, 5)
      // Labels are centred on x: keep the whole text inside the canvas (about 0.55 em per letter).
      const half = Math.min(46, (label.length * size * 0.55) / 2)
      return { ...s, x: clamp(x, 2 + half, 98 - half), y, x2: 0, y2: 0, size, label }
    }
    if (s.kind === 'box') return { ...s, x: Math.min(x, x2), y: Math.min(y, y2), x2: Math.max(x, x2), y2: Math.max(y, y2), size: 0, label }
    return { ...s, x, y, x2, y2, size: 0, label }
  })
  // drop empty labels and zero-length lines
  const kept = shapes.filter((s) =>
    s.kind === 'label' ? s.label.length > 0 : s.kind === 'arrow' || s.kind === 'line' ? Math.hypot(s.x2 - s.x, s.y2 - s.y) > 2 : s.kind === 'box' ? s.x2 - s.x > 2 && s.y2 - s.y > 2 : true,
  )
  return { title: raw.title.trim().slice(0, 60), shapes: kept }
}

export async function pipSketch(topic: string, lesson: string): Promise<CallResult<Sketch>> {
  const r = await runCall(
    'pip_sketch',
    {
      key: 'pip_sketch',
      mode: InferenceMode.PREFER_IN_CLOUD,
      cloudModel: rcString('cloud_model_hint'),
      schema: pipSketchSchema,
      mime: 'application/json',
      temperature: 0.4,
    },
    pipSketchPrompt(topic, lesson),
    pipSketchZod,
  )
  return { ...r, data: tidySketch(r.data) }
}
