// Screen 4: Exam. Pip answers one question at a time on-device, with a reason quoting your lesson.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, X } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { Pip } from '@/components/Pip'
import { Card, Eyebrow } from '@/components/ui/card'
import { SourceBadge } from '@/components/SourceBadge'
import { runExam } from '@/ai/pipExam'
import { PipAIError } from '@/ai/client'
import { CHOICES, groupByMisconception, scoreExam, type ExamAnswer } from '@/ai/scoring'
import { addClassVote, saveAttempt } from '@/lib/db'
import { callServer, serverStatus } from '@/lib/server'
import { reportLiveScore } from '@/lib/live'
import { recordExamProgress } from '@/lib/progressStore'
import { track } from '@/firebase'
import { hintStyle } from '@/ai/hint'
import { rcBool } from '@/config/remote'
import { canSpeak, hush, say, setVoiceOn, useVoiceOn } from '@/lib/speak'
import { Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Exam() {
  const { s, d } = useApp()
  const [answers, setAnswers] = useState<ExamAnswer[]>([])
  // Live reason while Nano writes it (first sample of each question, on device).
  const [thinking, setThinking] = useState<{ index: number; text: string } | null>(null)
  const started = useRef(false)
  const total = s.exam.length
  const current = s.exam[answers.length]
  const done = answers.length === total

  useEffect(() => {
    if (started.current || !s.learner) return
    started.current = true
    const learner = s.learner
    const lesson = s.lesson
    void (async () => {
      try {
        const all = await runExam(
          lesson,
          s.exam,
          learner,
          (a) => setAnswers((prev) => [...prev, a]),
          (text, index) => setThinking({ index, text }),
        )
        const score = scoreExam(all)
        const n = s.attempts.length + 1
        const prev = s.attempts.at(-1)?.score
        track('teach_attempt', { pack: s.packId ?? '', n, score, total })
        // A/B Testing goal: score_up, split by the hint style the learner saw.
        if (prev !== undefined && score > prev) track('score_up', { pack: s.packId ?? '', from: prev, to: score, hint_style: hintStyle() })
        d({ type: 'attempt', attempt: { n, score, total, answers: all, lesson, hint: null } })
        // Streaks and badges. "Fixed" = a mix-up Pip fell for last time that it no longer falls for.
        const before = s.attempts.at(-1)
        const tagsNow = new Set(groupByMisconception(s.exam, all).map((g) => g.tag))
        const fixedTags = before
          ? groupByMisconception(s.exam, before.answers).filter((g) => g.tag !== 'not-covered' && !tagsNow.has(g.tag)).length
          : 0
        recordExamProgress({
          score,
          total,
          prevScore: prev ?? null,
          attemptNo: n,
          fixedTags,
          allOnDevice: all.every((a) => a.inferenceSource === 'ON_DEVICE'),
        }, s.packId ? { packId: s.packId, topic: s.topic } : undefined)
        // Live Teach-off: push the score to the class leaderboard (Realtime Database).
        if (s.live && s.uid)
          void reportLiveScore(s.live, s.uid, score, total).catch((err) => console.warn('[pip] live score failed', String(err)))
        if (s.uid && s.packId) {
          const uid = s.uid
          const packId = s.packId
          const classCode = s.classCode
          const clientStats = (attemptId: string | null) => {
            if (!classCode || !attemptId) return
            const tags = groupByMisconception(s.exam, all).map((g) => g.tag)
            void addClassVote(classCode, packId, attemptId, uid, tags).catch((err) => console.warn('[pip] could not update class stats', String(err)))
          }
          void (async () => {
            const id = await saveAttempt({
              uid,
              packId,
              lesson,
              score,
              answers: all.map(({ qid, answer, correct, inferenceSource }) => ({ qid, answer, correct, inferenceSource })),
              hint: null,
            }).catch((err) => {
              console.warn('[pip] could not save attempt', String(err))
              return null
            })
            if (!classCode) return
            // Class packs: Pip's server counts the stats once (and embeds the lesson for vector
            // search) when it is configured; otherwise the client adds one verified vote for this attempt.
            const server = id && navigator.onLine ? (await serverStatus()).admin : false
            if (!server) return clientStats(id)
            await callServer('/api/attempt', { attemptId: id }).catch((err) => {
              console.warn('[pip] server stats failed, counting on the client', String(err))
              clientStats(id)
            })
          })()
        }
        setTimeout(() => d({ type: 'go', screen: 'feedback' }), 1400)
      } catch (e) {
        toast.error(e instanceof PipAIError ? e.friendly : 'The exam stopped early. Please try again.')
        d({ type: 'go', screen: 'teach' })
      }
    })()
  }, [d, s])

  const latest = answers.at(-1)
  const score = scoreExam(answers)
  // Wake Pip's server (free instances sleep) while the exam runs, for class stats at the end.
  useEffect(() => {
    if (s.classCode) void serverStatus()
  }, [s.classCode])
  const voiceOn = useVoiceOn()
  const voiceAllowed = rcBool('pip_speaks') && canSpeak()

  // Pip speaks at the moments that matter. Gemini TTS has a small daily quota (10 a day on the
  // free tier), so reading all 12 answers aloud is opt-in (Remote Config speak_each_answer).
  useEffect(() => {
    if (!latest || !voiceAllowed || !rcBool('speak_each_answer')) return
    const q = s.exam[answers.length - 1]
    const pick = latest.answer === 'unsure' ? -1 : CHOICES.indexOf(latest.answer)
    say(pick < 0 ? latest.reason : `${q?.options[pick] ?? ''}. ${latest.reason}`)
  }, [latest, voiceAllowed, answers.length, s.exam])
  useEffect(() => {
    if (!done || !voiceAllowed || total === 0) return
    const passed = score / total >= 0.75
    say(
      passed
        ? `I got ${score} out of ${total}. I passed! Thank you for teaching me.`
        : score === 0
          ? `I got ${score} out of ${total}. I only know what you taught me, so let's find the gaps together.`
          : `I got ${score} out of ${total}. Can you help me with the ones I missed?`,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done])
  // Leaving mid-exam silences Pip; the end-of-exam line keeps playing over the Feedback screen.
  const doneRef = useRef(false)
  doneRef.current = done
  useEffect(
    () => () => {
      if (!doneRef.current) hush()
    },
    [],
  )
  const mood = done ? (score / total >= 0.75 ? 'happy' : 'sad') : 'thinking'

  return (
    <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
      <aside className="flex flex-col items-center lg:sticky lg:top-24 lg:self-start">
        <Pip mood={mood} size={170} />
        <div className="mt-4 text-center">
          <Eyebrow>Score so far</Eyebrow>
          <p className="font-display text-5xl tabular-nums">
            {score}
            <span className="text-2xl text-ink-3">/{total}</span>
          </p>
        </div>
        <div className="mt-4 flex flex-wrap justify-center gap-1.5" aria-label="Answers">
          {s.exam.map((q, i) => {
            const a = answers[i]
            return (
              <motion.span
                key={q.id}
                layout
                className={cn(
                  'size-3 rounded-full border',
                  !a && i === answers.length && 'animate-pulse border-ink bg-paper-2',
                  !a && i !== answers.length && 'border-line',
                  a?.correct && 'border-good bg-good',
                  a && !a.correct && 'border-bad bg-bad',
                )}
              />
            )
          })}
        </div>
        {latest && <SourceBadge source={latest.inferenceSource} className="mt-4" />}
        {voiceAllowed && (
          <button
            onClick={() => setVoiceOn(!voiceOn)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-ink-2 hover:bg-paper-2 hover:text-ink"
            aria-pressed={voiceOn}
          >
            {voiceOn ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
            {voiceOn ? 'Pip speaks' : 'Pip is muted'}
          </button>
        )}
      </aside>

      <div>
        <Eyebrow>{done ? 'Exam finished' : `Question ${answers.length + 1} of ${total}`}</Eyebrow>
        <h1 className="mt-2 font-display text-3xl tracking-tight">{s.topic}</h1>

        <AnimatePresence mode="popLayout">
          {current && (
            <motion.div key={current.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <Card className="mt-6 p-6">
                <p className="font-display text-2xl leading-snug">{current.stem}</p>
                <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                  {current.options.map((o, i) => (
                    <li key={i} className="flex items-start gap-3 rounded-lg border border-line px-3 py-2.5 text-sm">
                      <span className="font-mono text-ink-3">{CHOICES[i]}</span>
                      {o}
                    </li>
                  ))}
                </ul>
                <p className="mt-4 flex items-center gap-2 text-sm text-ink-3">
                  <span className="inline-flex gap-1">
                    {[0, 1, 2].map((k) => (
                      <motion.span key={k} className="size-1.5 rounded-full bg-ink-3" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1, repeat: Infinity, delay: k * 0.15 }} />
                    ))}
                  </span>
                  {thinking?.index === answers.length ? (
                    <span className="font-display text-base italic text-ink-2">
                      “{thinking.text}
                      <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-ink" />”
                    </span>
                  ) : (
                    'Pip is thinking. Three tries, majority wins.'
                  )}
                </p>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        <ol className="mt-6 space-y-3">
          <AnimatePresence initial={false}>
            {[...answers].reverse().map((a, ri) => {
              const i = answers.length - 1 - ri
              const q = s.exam[i]!
              const pick = a.answer === 'unsure' ? -1 : CHOICES.indexOf(a.answer)
              return (
                <motion.li key={a.qid} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
                  <Card className={cn('p-4', ri === 0 && 'shadow-[var(--shadow-lift)]')}>
                    <div className="flex items-start gap-3">
                      <span className={cn('mt-0.5 grid size-6 shrink-0 place-items-center rounded-full', a.correct ? 'bg-good-soft text-good' : 'bg-bad-soft text-bad')}>
                        {a.correct ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-ink-2">
                          <span className="font-mono text-ink-3">Q{i + 1}</span> {q.stem}
                        </p>
                        <p className="mt-1 text-sm">
                          Pip chose{' '}
                          <span className="font-medium">
                            {pick < 0 ? 'unsure' : `${a.answer}) ${q.options[pick]}`}
                          </span>
                        </p>
                        <p className="mt-2 font-display text-lg italic leading-snug">
                          “{ri === 0 ? <Typewriter text={a.reason} /> : a.reason}”
                        </p>
                      </div>
                      <SourceBadge source={a.inferenceSource} className="shrink-0" />
                    </div>
                  </Card>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ol>
      </div>
    </div>
  )
}

function Typewriter({ text }: { text: string }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    const id = setInterval(() => setN((k) => (k >= text.length ? (clearInterval(id), k) : k + 1)), 18)
    return () => clearInterval(id)
  }, [text])
  return (
    <>
      {text.slice(0, n)}
      {n < text.length && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-ink" />}
    </>
  )
}
