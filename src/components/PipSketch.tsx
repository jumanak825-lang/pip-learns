// Pip's sketch: the picture in Pip's head after your lesson, drawn in a hand-drawn style.
// The model only returns shapes and short labels; this component draws them as SVG.
import { useState } from 'react'
import { motion } from 'motion/react'
import { Loader2, PencilLine } from 'lucide-react'
import { toast } from 'sonner'
import { pipSketch, type Sketch, type SketchShape } from '@/ai/pipSketch'
import { PipAIError } from '@/ai/client'
import type { Source } from '@/lib/telemetry'
import { track } from '@/firebase'
import { Button } from './ui/button'
import { Card, Eyebrow } from './ui/card'
import { SourceBadge } from './SourceBadge'

const COLOR: Record<SketchShape['color'], string> = {
  ink: 'var(--color-ink)',
  pip: 'var(--color-pip)',
  blue: 'var(--color-cloud)',
  green: 'var(--color-good)',
  red: 'var(--color-bad)',
}

export function PipSketch({ topic, lesson }: { topic: string; lesson: string }) {
  const [sketch, setSketch] = useState<Sketch | null>(null)
  const [source, setSource] = useState<Source | null>(null)
  const [busy, setBusy] = useState(false)

  async function draw() {
    setBusy(true)
    try {
      const r = await pipSketch(topic, lesson)
      if (r.data.shapes.length === 0) throw new Error('empty sketch')
      setSketch(r.data)
      setSource(r.source)
      track('pip_sketch', { source: r.source, shapes: r.data.shapes.length })
    } catch (e) {
      toast.error(e instanceof PipAIError ? e.friendly : 'Pip could not draw that. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="overflow-hidden p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Eyebrow className="flex items-center gap-2">
          <PencilLine className="size-3.5" /> Pip&apos;s sketch
        </Eyebrow>
        {source && <SourceBadge source={source} />}
      </div>
      {!sketch ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-md text-sm text-ink-2">Ask Pip to draw what it pictures from your lesson. Wrong ideas show up in the drawing too.</p>
          <Button variant="outline" onClick={() => void draw()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <PencilLine />} Draw it
          </Button>
        </div>
      ) : (
        <div className="mt-4">
          <SketchCanvas sketch={sketch} />
          <p className="mt-2 text-center font-display text-lg italic">“{sketch.title}”</p>
          <div className="mt-2 flex justify-center">
            <Button variant="ghost" size="sm" onClick={() => void draw()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <PencilLine />} Draw again
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

export function SketchCanvas({ sketch }: { sketch: Sketch }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={`Pip's sketch: ${sketch.title}`} className="mx-auto block aspect-square w-full max-w-md rounded-xl border border-line bg-paper-2/40">
      <defs>
        {/* A slight wobble so lines look drawn by hand. */}
        <filter id="pip-hand">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" />
          <feDisplacementMap in="SourceGraphic" scale="0.9" />
        </filter>
        <marker id="pip-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="context-stroke" />
        </marker>
      </defs>
      <g strokeLinecap="round" strokeLinejoin="round">
        {sketch.shapes.map((s, i) => (
          <motion.g key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 * i }}>
            <Shape s={s} />
          </motion.g>
        ))}
      </g>
    </svg>
  )
}

function Shape({ s }: { s: SketchShape }) {
  const c = COLOR[s.color]
  const text = (x: number, y: number, size: number) =>
    s.label ? (
      <text x={x} y={y} fontSize={size} textAnchor="middle" dominantBaseline="middle" fill="var(--color-ink)" fontFamily="var(--font-display, serif)">
        {s.label}
      </text>
    ) : null
  switch (s.kind) {
    case 'circle':
      return (
        <>
          <circle filter="url(#pip-hand)" cx={s.x} cy={s.y} r={s.size} fill={c} fillOpacity={0.12} stroke={c} strokeWidth={0.8} />
          {text(s.x, s.y, Math.min(4, s.size * 0.5))}
        </>
      )
    case 'box':
      return (
        <>
          <rect filter="url(#pip-hand)" x={s.x} y={s.y} width={s.x2 - s.x} height={s.y2 - s.y} rx={1.5} fill={c} fillOpacity={0.1} stroke={c} strokeWidth={0.8} />
          {text((s.x + s.x2) / 2, s.y + 3.5, 3.2)}
        </>
      )
    case 'arrow':
    case 'line':
      return (
        <>
          <line filter="url(#pip-hand)" x1={s.x} y1={s.y} x2={s.x2} y2={s.y2} stroke={c} strokeWidth={0.8} markerEnd={s.kind === 'arrow' ? 'url(#pip-arrow)' : undefined} />
          {s.label ? text((s.x + s.x2) / 2, (s.y + s.y2) / 2 - 2.5, 3) : null}
        </>
      )
    case 'label':
      return (
        <text x={s.x} y={s.y} fontSize={s.size} textAnchor="middle" dominantBaseline="middle" fill={c} fontFamily="var(--font-display, serif)">
          {s.label}
        </text>
      )
  }
}
