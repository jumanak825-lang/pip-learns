// UI for the tutor's function calls: highlightSentence() marks lesson lines, addPractice() adds
// a practice question for the learner.
import { useState } from 'react'
import { motion } from 'motion/react'
import { Check, Highlighter, Target, X } from 'lucide-react'
import { Card, Eyebrow } from './ui/card'
import { SourceBadge } from './SourceBadge'
import type { Practice, TutorMarks } from '@/ai/tutorTools'
import { CHOICES } from '@/ai/scoring'
import { splitSentences } from '@/lib/sentences'
import type { Source } from '@/lib/telemetry'
import { track } from '@/firebase'
import { cn } from '@/lib/utils'

/** The lesson with the tutor's marked sentences highlighted, plus why each one was marked. */
export function MarkedLesson({ lesson, marks, source }: { lesson: string; marks: TutorMarks; source: Source | null }) {
  const sentences = splitSentences(lesson)
  const byIdx = new Map(marks.highlights.map((h, k) => [h.sentence, { ...h, k: k + 1 }]))
  if (marks.highlights.length === 0) return null
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between gap-3">
        <Eyebrow className="flex items-center gap-2">
          <Highlighter className="size-3.5" /> The tutor marked {marks.highlights.length === 1 ? 'one line' : `${marks.highlights.length} lines`}
        </Eyebrow>
        {source && <SourceBadge source={source} />}
      </div>
      <p className="mt-4 max-h-64 overflow-y-auto font-display text-lg leading-relaxed">
        {sentences.map((s, i) => {
          const h = byIdx.get(i)
          return (
            <span key={i}>
              {h ? (
                <motion.mark
                  initial={{ backgroundSize: '0% 100%' }}
                  animate={{ backgroundSize: '100% 100%' }}
                  transition={{ duration: 0.6, delay: 0.2 * h.k }}
                  className="rounded bg-no-repeat px-0.5 text-ink"
                  style={{ backgroundImage: 'linear-gradient(var(--bad-soft), var(--bad-soft))', backgroundColor: 'transparent' }}
                >
                  <sup className="mr-0.5 font-mono text-[10px] text-bad">{h.k}</sup>
                  {s.text}
                </motion.mark>
              ) : (
                <span className="text-ink-2">{s.text}</span>
              )}{' '}
            </span>
          )
        })}
      </p>
      <ol className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
        {marks.highlights.map((h, k) => (
          <li key={h.sentence} className="flex gap-2">
            <span className="font-mono text-xs text-bad">{k + 1}</span>
            <span className="text-ink-2">{h.why}</span>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** A practice question for the learner (not Pip). Answer reveals right or wrong and why. */
export function PracticeCard({ p, pack }: { p: Practice; pack: string }) {
  const [pick, setPick] = useState<number | null>(null)
  return (
    <Card className="p-6">
      <Eyebrow className="flex items-center gap-2">
        <Target className="size-3.5" /> Try it yourself
      </Eyebrow>
      <p className="mt-3 font-display text-xl leading-snug">{p.stem}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {p.options.map((o, i) => {
          const chosen = pick === i
          const right = pick !== null && i === p.correct
          return (
            <li key={i}>
              <button
                disabled={pick !== null}
                onClick={() => {
                  setPick(i)
                  track('practice_answered', { pack, correct: i === p.correct })
                }}
                className={cn(
                  'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition',
                  pick === null && 'border-line hover:border-ink hover:bg-paper-2',
                  right && 'border-good bg-good-soft',
                  chosen && !right && 'border-bad bg-bad-soft',
                  pick !== null && !chosen && !right && 'border-line opacity-60',
                )}
              >
                <span className="font-mono text-ink-3">{CHOICES[i]}</span>
                <span className="flex-1">{o}</span>
                {right && <Check className="size-4 text-good" />}
                {chosen && !right && <X className="size-4 text-bad" />}
              </button>
            </li>
          )
        })}
      </ul>
      {pick !== null && (
        <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-sm text-ink-2">
          <span className={cn('font-medium', pick === p.correct ? 'text-good' : 'text-bad')}>
            {pick === p.correct ? 'Right. ' : 'Not quite. '}
          </span>
          {p.explain} Now put that idea in your lesson.
        </motion.p>
      )}
    </Card>
  )
}

/**
 * On the Teach screen: the lines the tutor marked last round. Click one to select it in the editor.
 * A line that no longer appears in the lesson counts as fixed.
 */
export function LinesToFix({
  marks,
  oldLesson,
  lesson,
  onSelect,
}: {
  marks: TutorMarks
  oldLesson: string
  lesson: string
  onSelect: (start: number, end: number) => void
}) {
  const old = splitSentences(oldLesson)
  const items = marks.highlights
    .map((h) => ({ ...h, text: old[h.sentence]?.text ?? '' }))
    .filter((h) => h.text)
  if (items.length === 0) return null
  return (
    <div className="mt-4 rounded-xl border border-bad/20 bg-bad-soft/50 p-4">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Highlighter className="size-4 text-bad" /> Lines the tutor marked
      </p>
      <ul className="mt-2 space-y-1.5 text-sm">
        {items.map((h) => {
          const at = lesson.indexOf(h.text)
          const fixed = at < 0
          return (
            <li key={h.sentence}>
              <button
                disabled={fixed}
                onClick={() => onSelect(at, at + h.text.length)}
                className={cn('w-full rounded-md px-2 py-1 text-left transition', fixed ? 'text-ink-3' : 'hover:bg-paper')}
              >
                {fixed ? (
                  <span className="flex items-center gap-1.5">
                    <Check className="size-3.5 shrink-0 text-good" />
                    <span className="line-through">{h.text}</span>
                  </span>
                ) : (
                  <>
                    <span className="text-ink">“{h.text}”</span>
                    <span className="block text-xs text-ink-3">{h.why}</span>
                  </>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
