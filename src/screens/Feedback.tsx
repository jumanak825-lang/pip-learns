// Screen 5: Feedback and re-teach. Wrong answers grouped by misconception, one hint, score line.
import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { ChevronDown, Lightbulb, Loader2, PencilLine, RotateCcw, Trophy } from 'lucide-react'
import { useApp, type Attempt } from '@/state'
import { Pip } from '@/components/Pip'
import { Button } from '@/components/ui/button'
import { Card, Eyebrow } from '@/components/ui/card'
import { SourceBadge } from '@/components/SourceBadge'
import { hint as getHint, hintStyle } from '@/ai/hint'
import { tutorTools } from '@/ai/tutorTools'
import { MarkedLesson, PracticeCard } from '@/components/TutorMarks'
import { PipHead } from '@/components/PipHead'
import { PipSketch } from '@/components/PipSketch'
import { ShareToHall } from '@/components/ShareToHall'
import { Viva } from '@/components/Viva'
import { rcBool } from '@/config/remote'
import { CHOICES, groupByMisconception, humanTag } from '@/ai/scoring'
import type { Source } from '@/lib/telemetry'
import { track } from '@/firebase'
import { cn } from '@/lib/utils'

const PASS = 0.75

export function Feedback() {
  const { s, d } = useApp()
  const attempt = s.attempts.at(-1)
  const groups = useMemo(() => (attempt ? groupByMisconception(s.exam, attempt.answers) : []), [attempt, s.exam])
  const [hintSource, setHintSource] = useState<Source | null>(null)
  const [hintErr, setHintErr] = useState(false)
  const [marksSource, setMarksSource] = useState<Source | null>(null)
  const asked = useRef(false)
  const askedMarks = useRef(false)
  const passed = attempt ? attempt.score / attempt.total >= PASS : false

  useEffect(() => {
    if (!attempt || asked.current || attempt.hint || groups.length === 0) return
    asked.current = true
    getHint(s.topic, attempt.lesson, groups.slice(0, 3))
      .then((r) => {
        d({ type: 'hint', n: attempt.n, hint: r.data })
        setHintSource(r.source)
        track('hint_shown', { source: r.source, pack: s.packId ?? '', style: hintStyle() })
      })
      .catch(() => setHintErr(true))
  }, [attempt, groups, s.topic, s.packId, d])

  // Tutor tools (function calling, cloud only): mark the lesson lines behind wrong answers.
  useEffect(() => {
    if (!attempt || askedMarks.current || attempt.marks !== undefined || groups.length === 0) return
    if (!rcBool('tutor_tools') || attempt.score / attempt.total >= PASS) return
    askedMarks.current = true
    tutorTools(s.topic, attempt.lesson, groups.slice(0, 3))
      .then((r) => {
        d({ type: 'marks', n: attempt.n, marks: r.data })
        setMarksSource(r.source)
        track('tutor_marked', { lines: r.data.highlights.length, practice: r.data.practice.length })
      })
      .catch((err) => {
        // Optional extra: the hint and groups still work without it.
        console.warn('[pip] tutor tools failed', String(err))
        d({ type: 'marks', n: attempt.n, marks: null })
      })
  }, [attempt, groups, s.topic, d])

  if (!attempt) return null
  const prev = s.attempts.at(-2)
  const improved = !!prev && attempt.score > prev.score

  return (
    <div className="space-y-8">
      <div className="grid items-center gap-8 md:grid-cols-[auto_1fr]">
        <Pip mood={passed || improved ? 'happy' : 'sad'} size={150} />
        <div>
          <Eyebrow>Attempt {attempt.n}</Eyebrow>
          <h1 className="mt-2 font-display text-5xl tracking-tight">
            Pip scored <span className={passed ? 'text-good' : 'text-accent'}>{attempt.score}</span>
            <span className="text-ink-3">/{attempt.total}</span>
          </h1>
          <p className="mt-2 text-lg text-ink-2">
            {passed
              ? 'Pip passed. Your lesson covers the ideas that matter.'
              : improved && prev
                ? `Up ${attempt.score - prev.score} from last time. Keep going.`
                : 'Every wrong answer points to a gap in the lesson. Let us find it.'}
          </p>
        </div>
      </div>

      {s.attempts.length > 1 && <ScoreLine attempts={s.attempts} />}

      {!passed && (
        <Card className="overflow-hidden border-pip-2/40">
          <div className="flex items-start gap-4 bg-pip/15 p-6">
            <div className="rounded-lg bg-pip p-2 text-ink">
              <Lightbulb className="size-5" />
            </div>
            <div className="flex-1">
              <div className="flex items-center justify-between gap-3">
                <Eyebrow>Tutor hint</Eyebrow>
                {hintSource && <SourceBadge source={hintSource} />}
              </div>
              {attempt.hint ? (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <p className="mt-2 text-lg font-medium">{attempt.hint.gap}</p>
                  <p className="mt-2 font-display text-xl italic text-ink-2">{attempt.hint.question}</p>
                </motion.div>
              ) : hintErr ? (
                <p className="mt-2 text-ink-2">The tutor is unavailable right now. Look at the groups below for clues.</p>
              ) : (
                <p className="mt-2 flex items-center gap-2 text-ink-2">
                  <Loader2 className="size-4 animate-spin" /> The tutor is reading your lesson…
                </p>
              )}
            </div>
          </div>
        </Card>
      )}

      {!passed && attempt.marks && (
        <div className="grid gap-4 lg:grid-cols-2">
          <MarkedLesson lesson={attempt.lesson} marks={attempt.marks} source={marksSource} />
          {attempt.marks.practice[0] && <PracticeCard p={attempt.marks.practice[0]} pack={s.packId ?? ''} />}
        </div>
      )}
      {!passed && attempt.marks === undefined && rcBool('tutor_tools') && groups.length > 0 && (
        <p className="flex items-center gap-2 text-sm text-ink-3">
          <Loader2 className="size-3.5 animate-spin" /> The tutor is marking lines in your lesson…
        </p>
      )}

      {passed && rcBool('viva') && <Viva topic={s.topic} lesson={attempt.lesson} />}

      {passed && rcBool('hall_of_lessons') && <ShareToHall lesson={attempt.lesson} score={attempt.score} total={attempt.total} />}

      {rcBool('pip_head') && <PipHead topic={s.topic} lesson={attempt.lesson} marks={attempt.marks} passed={passed} />}
      {rcBool('pip_sketch') && <PipSketch topic={s.topic} lesson={attempt.lesson} />}

      {groups.length > 0 && (
        <section>
          <Eyebrow className="mb-3">Where Pip went wrong</Eyebrow>
          <div className="space-y-3">
            {groups.map((g, i) => (
              <Group key={g.tag} title={humanTag(g.tag)} count={g.questions.length} defaultOpen={i === 0}>
                <ul className="divide-y divide-line">
                  {g.questions.map(({ q, a }) => {
                    const pick = a.answer === 'unsure' ? -1 : CHOICES.indexOf(a.answer)
                    return (
                      <li key={q.id} className="py-3 text-sm">
                        <p className="font-medium">{q.stem}</p>
                        <p className="mt-1 text-ink-2">
                          Pip said <span className="text-bad">{pick < 0 ? 'unsure' : q.options[pick]}</span>
                          <span className="text-ink-3"> because “{a.reason}”</span>
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </Group>
            ))}
          </div>
          <p className="mt-3 text-xs text-ink-3">The right answers stay hidden. Fix the lesson, not the test.</p>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        {passed ? (
          <>
            <Button size="lg" onClick={() => d({ type: 'reset-topic' })}>
              <Trophy /> Teach a new topic
            </Button>
            <Button size="lg" variant="outline" onClick={() => d({ type: 'go', screen: 'teach' })}>
              <PencilLine /> Polish the lesson
            </Button>
          </>
        ) : (
          <>
            <Button size="lg" onClick={() => d({ type: 'go', screen: 'teach' })}>
              <PencilLine /> Edit lesson and re-teach
            </Button>
            <Button size="lg" variant="ghost" onClick={() => d({ type: 'go', screen: 'exam' })}>
              <RotateCcw /> Retest same lesson
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

function Group({ title, count, defaultOpen, children }: { title: string; count: number; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <Card>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-5 py-4 text-left" aria-expanded={open}>
        <span className="flex items-center gap-3">
          <span className="grid size-7 place-items-center rounded-full bg-bad-soft font-mono text-xs text-bad">{count}</span>
          <span className="font-medium">{title}</span>
        </span>
        <ChevronDown className={cn('size-4 text-ink-3 transition', open && 'rotate-180')} />
      </button>
      {open && <div className="border-t border-line px-5">{children}</div>}
    </Card>
  )
}

function ScoreLine({ attempts }: { attempts: Attempt[] }) {
  const W = 1000
  const H = 150
  const P = 24
  const max = attempts[0]?.total ?? 12
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, attempts.length - 1)
  const y = (v: number) => H - P - (v / max) * (H - 2 * P)
  const path = attempts.map((a, i) => `${i ? 'L' : 'M'}${x(i)},${y(a.score)}`).join(' ')
  return (
    <Card className="p-5">
      <Eyebrow>Score across attempts</Eyebrow>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto max-h-40 w-full" role="img" aria-label={`Scores: ${attempts.map((a) => a.score).join(', ')}`}>
        <line x1={P} x2={W - P} y1={y(max * PASS)} y2={y(max * PASS)} stroke="var(--good)" strokeDasharray="4 4" opacity="0.6" />
        <text x={P} y={y(max * PASS) - 6} textAnchor="start" className="fill-good font-mono text-[10px]">
          pass
        </text>
        <motion.path d={path} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />
        {attempts.map((a, i) => (
          <g key={a.n}>
            <circle cx={x(i)} cy={y(a.score)} r="5" fill="var(--paper)" stroke="var(--accent)" strokeWidth="2.5" />
            <text x={x(i)} y={y(a.score) - 10} textAnchor="middle" className="fill-ink font-mono text-[11px]">
              {a.score}
            </text>
          </g>
        ))}
      </svg>
    </Card>
  )
}
