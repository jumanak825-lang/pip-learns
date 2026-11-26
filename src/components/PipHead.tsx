// "Inside Pip's head": what Pip believes after your lesson, as thought bubbles around Pip.
// Beliefs that came from a line the tutor marked are shown in red: the wrong idea, visible.
import { useState } from 'react'
import { motion } from 'motion/react'
import { Brain, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { pipHead, type Belief } from '@/ai/pipHead'
import { PipAIError } from '@/ai/client'
import type { TutorMarks } from '@/ai/tutorTools'
import type { Source } from '@/lib/telemetry'
import { track } from '@/firebase'
import { Pip } from './Pip'
import { Button } from './ui/button'
import { Card, Eyebrow } from './ui/card'
import { SourceBadge } from './SourceBadge'
import { cn } from '@/lib/utils'

/** Bubble spots around Pip (percent of the stage), in reading order. */
const SPOTS = [
  { left: 4, top: 6 },
  { left: 58, top: 2 },
  { left: 66, top: 52 },
  { left: 2, top: 58 },
  { left: 34, top: 80 },
]

export function PipHead({ topic, lesson, marks, passed }: { topic: string; lesson: string; marks?: TutorMarks | null; passed: boolean }) {
  const [beliefs, setBeliefs] = useState<Belief[] | null>(null)
  const [source, setSource] = useState<Source | null>(null)
  const [busy, setBusy] = useState(false)
  const flagged = new Set((marks?.highlights ?? []).map((h) => h.sentence))

  async function look() {
    setBusy(true)
    try {
      const r = await pipHead(topic, lesson)
      setBeliefs(r.data)
      setSource(r.source)
      track('pip_head', { source: r.source, beliefs: r.data.length, flagged: r.data.filter((b) => flagged.has(b.sentence)).length })
    } catch (e) {
      toast.error(e instanceof PipAIError ? e.friendly : 'Pip could not gather its thoughts. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const wrongOnes = beliefs?.filter((b) => flagged.has(b.sentence)).length ?? 0
  return (
    <Card className="overflow-hidden p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Eyebrow className="flex items-center gap-2">
          <Brain className="size-3.5" /> Inside Pip&apos;s head
        </Eyebrow>
        {source && <SourceBadge source={source} />}
      </div>
      {!beliefs ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-md text-sm text-ink-2">See what Pip now believes because of your lesson, and which line taught each idea.</p>
          <Button variant="outline" onClick={() => void look()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Brain />} Look inside
          </Button>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-ink-2">
            {wrongOnes > 0
              ? `${wrongOnes === 1 ? 'One belief comes' : `${wrongOnes} beliefs come`} from a line the tutor marked. That is the idea to fix.`
              : passed
                ? 'This is what Pip learned from you.'
                : 'These are the ideas your lesson gave Pip. Check each one against what is true.'}
          </p>
          {/* Wide screens: bubbles around Pip. */}
          <div className="relative mt-4 hidden h-80 sm:block">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
              <Pip mood={wrongOnes > 0 ? 'confused' : 'happy'} size={120} />
            </div>
            {beliefs.map((b, i) => (
              <Bubble key={i} b={b} wrong={flagged.has(b.sentence)} style={SPOTS[i % SPOTS.length]!} delay={0.12 * i} />
            ))}
          </div>
          {/* Phones: a list. */}
          <ul className="mt-4 space-y-2 sm:hidden">
            {beliefs.map((b, i) => (
              <li key={i} className={cn('rounded-xl border px-3 py-2 text-sm', flagged.has(b.sentence) ? 'border-bad/40 bg-bad-soft' : 'border-line bg-paper-2/50')}>
                <span className="font-display italic">“{b.belief}”</span>
                {b.sentence >= 0 && <span className="ml-1 font-mono text-[11px] text-ink-3">line {b.sentence + 1}</span>}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}

function Bubble({ b, wrong, style, delay }: { b: Belief; wrong: boolean; style: { left: number; top: number }; delay: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1, y: [0, -4, 0] }}
      transition={{ delay, opacity: { delay }, scale: { delay, type: 'spring', stiffness: 260, damping: 18 }, y: { delay: delay + 0.6, duration: 4, repeat: Infinity, ease: 'easeInOut' } }}
      className={cn(
        'absolute max-w-[32%] rounded-2xl border px-3 py-2 text-sm shadow-[var(--shadow-card)]',
        wrong ? 'border-bad/40 bg-bad-soft text-ink' : 'border-line bg-paper text-ink',
      )}
      style={{ left: `${style.left}%`, top: `${style.top}%` }}
    >
      <span className="font-display leading-snug italic">“{b.belief}”</span>
      {b.sentence >= 0 && (
        <span className={cn('mt-0.5 block font-mono text-[10px]', wrong ? 'text-bad' : 'text-ink-3')}>
          from line {b.sentence + 1}
          {wrong ? ', marked by the tutor' : ''}
        </span>
      )}
    </motion.div>
  )
}
