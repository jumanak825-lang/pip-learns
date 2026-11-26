// The Professor's viva: after Pip passes, the learner answers 3 questions out loud.
// The Professor speaks (browser voice), Chrome transcribes the answer, Gemini (AI Logic, cloud) judges.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, CircleDashed, GraduationCap, Keyboard, Loader2, Mic, Radio, Square, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { vivaJudge, vivaPassed, vivaQuestions, type Verdict } from '@/ai/viva'
import { PipAIError } from '@/ai/client'
import { professorSay } from '@/lib/speak'
import { useListen } from '@/lib/listen'
import { awardBadge } from '@/lib/progressStore'
import { track } from '@/firebase'
import { Button } from './ui/button'
import { Card, Eyebrow } from './ui/card'
import { cn } from '@/lib/utils'
import { startLiveViva, type LiveVivaHandle } from '@/ai/liveViva'
import { liveRelayUrl } from '@/lib/liveRelay'
import { hush } from '@/lib/speak'

type Turn = { question: string; answer: string; verdict: Verdict; feedback: string }
type Phase =
  | { kind: 'intro' }
  | { kind: 'loading' }
  | { kind: 'ask'; i: number }
  | { kind: 'judging'; i: number }
  | { kind: 'feedback'; i: number }
  | { kind: 'done' }
  | { kind: 'connecting' }
  | { kind: 'live' }

const VERDICT = {
  solid: { label: 'Solid', icon: CheckCircle2, cls: 'text-good' },
  partly: { label: 'Partly', icon: CircleDashed, cls: 'text-pip-2' },
  missing: { label: 'Missing', icon: XCircle, cls: 'text-bad' },
} as const

export function Viva({ topic, lesson }: { topic: string; lesson: string }) {
  const [phase, setPhase] = useState<Phase>({ kind: 'intro' })
  const [questions, setQuestions] = useState<string[]>([])
  const [turns, setTurns] = useState<Turn[]>([])
  const [typing, setTyping] = useState(false)
  const mic = useListen()
  const live = useRef<LiveVivaHandle | null>(null)
  const canLive = !!liveRelayUrl()
  const lastAnswerAt = useRef(0)
  useEffect(() => () => void live.current?.stop(), [])
  // Wake the relay early (free hosts sleep when idle), so the live viva connects quickly.
  useEffect(() => {
    if (canLive) void fetch(liveRelayUrl().replace(/^ws/, 'http').replace(/\/?$/, '/healthz'), { mode: 'no-cors' }).catch(() => undefined)
  }, [canLive])

  // Live viva: real-time voice with the Gemini Live API (through Pip's relay). Falls back to the
  // turn-based viva if the live connection cannot be made.
  async function startLive() {
    setPhase({ kind: 'connecting' })
    setTurns([])
    setQuestions([])
    hush()
    try {
      live.current = await startLiveViva({
        topic,
        lesson,
        onAnswer: (a) =>
          setTurns((t) => {
            const turn = { question: a.question, answer: '', verdict: a.verdict, feedback: a.feedback }
            // A second call within a few seconds is the same answer, spoken in two breaths: replace it.
            const now = Date.now()
            const merge = t.length > 0 && now - lastAnswerAt.current < 8000
            lastAnswerAt.current = now
            return merge ? [...t.slice(0, -1), turn] : [...t, turn]
          }),
        onEnd: (passed) => {
          track('viva_done', { passed, live: true })
          if (passed) awardBadge('viva')
          // Let the Professor say goodbye, then close.
          setTimeout(() => void finishLive(), 6000)
        },
        onClose: () => setPhase((p) => (p.kind === 'live' ? { kind: 'done' } : p)),
      })
      track('viva_start', { live: true })
      setPhase({ kind: 'live' })
    } catch (e) {
      console.warn('[pip] live viva unavailable, using the turn-based viva', String((e as Error)?.message ?? e))
      toast('The live line is busy, so the Professor will ask one question at a time.')
      await start()
    }
  }

  async function finishLive() {
    await live.current?.stop()
    live.current = null
    setPhase({ kind: 'done' })
  }

  async function start() {
    setPhase({ kind: 'loading' })
    try {
      const qs = await vivaQuestions(topic, lesson)
      if (qs.length === 0) throw new PipAIError('no questions', 'The Professor is busy. Try again in a moment.')
      setQuestions(qs)
      setTurns([])
      track('viva_start', { questions: qs.length })
      await ask(qs, 0)
    } catch (e) {
      setPhase({ kind: 'intro' })
      toast.error(e instanceof PipAIError ? e.friendly : 'The Professor could not start the viva.')
    }
  }

  async function ask(qs: string[], i: number) {
    mic.setText('')
    setTyping(!mic.supported)
    setPhase({ kind: 'ask', i })
    await professorSay(`${i === 0 ? 'First question. ' : i === qs.length - 1 ? 'Last question. ' : 'Next. '}${qs[i]}`)
  }

  async function submit(i: number) {
    mic.stop()
    const answer = mic.text.trim()
    setPhase({ kind: 'judging', i })
    try {
      const j = await vivaJudge(topic, questions[i]!, answer, lesson)
      const next = [...turns, { question: questions[i]!, answer, ...j }]
      setTurns(next)
      setPhase({ kind: 'feedback', i })
      await professorSay(j.feedback)
    } catch (e) {
      setPhase({ kind: 'ask', i })
      toast.error(e instanceof PipAIError ? e.friendly : 'The Professor did not catch that. Try again.')
    }
  }

  async function next(i: number) {
    if (i + 1 < questions.length) return ask(questions, i + 1)
    const passed = vivaPassed(turns.map((t) => t.verdict))
    track('viva_done', { passed, solid: turns.filter((t) => t.verdict === 'solid').length })
    if (passed) awardBadge('viva')
    setPhase({ kind: 'done' })
    await professorSay(passed ? 'Well done. You clearly understand this. Viva passed.' : 'Good effort. Look at the ideas I mentioned, then try again.')
  }

  const i = 'i' in phase ? phase.i : 0
  const current = turns[i]
  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line bg-accent-soft/40 px-5 py-3">
        <span className="grid size-9 place-items-center rounded-full bg-accent text-accent-ink">
          <GraduationCap className="size-5" />
        </span>
        <div className="flex-1">
          <Eyebrow>The Professor&apos;s viva</Eyebrow>
          <p className="text-xs text-ink-3">Pip passed. Now show the Professor you understand it too, out loud.</p>
        </div>
        {questions.length > 0 && phase.kind !== 'intro' && phase.kind !== 'done' && (
          <span className="font-mono text-xs text-ink-3">
            {Math.min(i + 1, questions.length)}/{questions.length}
          </span>
        )}
      </div>

      <div className="p-5">
        <AnimatePresence mode="wait">
          {phase.kind === 'intro' && (
            <motion.div key="intro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap items-center justify-between gap-4">
              <p className="max-w-md text-sm text-ink-2">
                Three short questions about your lesson. Answer by speaking, the way you would in class. It takes about two minutes.
              </p>
              <div className="flex flex-col items-end gap-1">
                {canLive ? (
                  <>
                    <Button onClick={() => void startLive()}>
                      <Radio /> Start live viva
                    </Button>
                    <button onClick={() => void start()} className="text-xs text-ink-3 hover:text-ink">
                      or answer one question at a time
                    </button>
                  </>
                ) : (
                  <Button onClick={() => void start()}>
                    <Mic /> Start the viva
                  </Button>
                )}
              </div>
            </motion.div>
          )}

          {phase.kind === 'loading' && (
            <motion.p key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 text-sm text-ink-2">
              <Loader2 className="size-4 animate-spin" /> The Professor is reading your lesson…
            </motion.p>
          )}

          {phase.kind === 'connecting' && (
            <motion.p key="connecting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2 text-sm text-ink-2">
              <Loader2 className="size-4 animate-spin" /> Calling the Professor… allow the microphone if Chrome asks.
            </motion.p>
          )}

          {phase.kind === 'live' && (
            <motion.div key="live" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              <div className="flex items-center gap-4">
                <span className="relative flex size-12 items-center justify-center">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent/30" />
                  <span className="relative grid size-12 place-items-center rounded-full bg-accent text-accent-ink">
                    <GraduationCap className="size-6" />
                  </span>
                </span>
                <div className="flex-1">
                  <p className="font-display text-xl">Live with the Professor</p>
                  <p className="text-sm text-ink-2">Listen, then answer out loud. You can interrupt, just like in class.</p>
                </div>
                <Button variant="outline" onClick={() => void finishLive()}>
                  <Square /> End
                </Button>
              </div>
              <ul className="mt-4 space-y-2">
                {turns.map((t, k) => (
                  <li key={k} className="rounded-lg border border-line px-3 py-2 text-sm">
                    <VerdictLine v={t.verdict} />
                    <span className="text-ink-2">{t.question}</span>
                    <p className="mt-1 text-ink">{t.feedback}</p>
                  </li>
                ))}
                {turns.length < 3 && (
                  <li className="flex items-center gap-2 text-sm text-ink-3">
                    <Mic className="size-4 animate-pulse text-accent" /> Question {turns.length + 1} of 3
                  </li>
                )}
              </ul>
              <p className="mt-3 text-xs text-ink-3">Gemini Live API through Firebase AI Logic. Your voice is not stored.</p>
            </motion.div>
          )}

          {(phase.kind === 'ask' || phase.kind === 'judging') && (
            <motion.div key={`ask-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <p className="font-display text-2xl leading-snug">{questions[i]}</p>
              {typing ? (
                <textarea
                  value={mic.text}
                  onChange={(e) => mic.setText(e.target.value)}
                  placeholder="Type your answer"
                  className="mt-4 h-24 w-full resize-none rounded-lg border border-line bg-paper-2/50 px-3 py-2 text-sm outline-none focus:border-ink"
                  autoFocus
                />
              ) : (
                <div className={cn('mt-4 min-h-16 rounded-lg border px-3 py-2 text-sm', mic.listening ? 'border-accent bg-accent-soft/30' : 'border-line bg-paper-2/40')}>
                  {mic.text || <span className="text-ink-3">{mic.listening ? 'Listening… speak your answer.' : 'Press Answer and speak.'}</span>}
                </div>
              )}
              {mic.error && mic.error !== 'no-speech' && (
                <p className="mt-2 text-xs text-bad">
                  {mic.error === 'not-allowed' ? 'Microphone blocked. Allow it in the address bar, or type instead.' : 'The microphone stopped. Try again or type instead.'}
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {!typing &&
                  (mic.listening ? (
                    <Button variant="outline" onClick={mic.stop}>
                      <Square /> Stop
                    </Button>
                  ) : (
                    <Button variant="outline" onClick={mic.start} disabled={phase.kind === 'judging'}>
                      <Mic /> Answer
                    </Button>
                  ))}
                <Button onClick={() => void submit(i)} disabled={phase.kind === 'judging' || !mic.text.trim()}>
                  {phase.kind === 'judging' ? <Loader2 className="animate-spin" /> : null} Done
                </Button>
                {!typing && (
                  <button onClick={() => (mic.stop(), setTyping(true))} className="ml-auto inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink">
                    <Keyboard className="size-3.5" /> Type instead
                  </button>
                )}
              </div>
            </motion.div>
          )}

          {phase.kind === 'feedback' && current && (
            <motion.div key={`fb-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <p className="text-sm text-ink-3">{current.question}</p>
              <p className="mt-1 text-sm italic text-ink-2">“{current.answer}”</p>
              <VerdictLine v={current.verdict} />
              <p className="mt-1 font-display text-lg leading-snug">{current.feedback}</p>
              <Button className="mt-4" onClick={() => void next(i)}>
                {i + 1 < questions.length ? 'Next question' : 'Finish'}
              </Button>
            </motion.div>
          )}

          {phase.kind === 'done' && (
            <motion.div key="done" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              <p className="font-display text-2xl">{vivaPassed(turns.map((t) => t.verdict)) ? 'Viva passed.' : 'Not yet. Nearly there.'}</p>
              <ul className="mt-3 space-y-2">
                {turns.map((t, k) => (
                  <li key={k} className="text-sm">
                    <VerdictLine v={t.verdict} />
                    <span className="text-ink-2">{t.question}</span>
                  </li>
                ))}
              </ul>
              <Button variant="ghost" className="mt-3" onClick={() => void (canLive ? startLive() : start())}>
                Try again
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Card>
  )
}

function VerdictLine({ v }: { v: Verdict }) {
  const x = VERDICT[v]
  const Icon = x.icon
  return (
    <span className={cn('mt-3 mr-2 inline-flex items-center gap-1 text-sm font-medium', x.cls)}>
      <Icon className="size-4" /> {x.label}
    </span>
  )
}
