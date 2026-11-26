// Screen 2: pick a topic. Pack library, class code, or new topic.
// New topic: build exam (cloud) -> probe (device) -> "Pip got N of M wrong. Teach him."
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Cloud, Cpu, FileText, Hash, Landmark, Loader2, NotebookPen, Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { PACKS } from '@/data/packs'
import { Button } from '@/components/ui/button'
import { Card, Eyebrow } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Pip } from '@/components/Pip'
import { buildExam } from '@/ai/buildExam'
import { probe } from '@/ai/probe'
import { PipAIError } from '@/ai/client'
import { examFromProbe, majorityVote, MIN_EXAM, pickExam, type Question } from '@/ai/scoring'
import { rcNumber, rcString } from '@/config/remote'
import { findPackByClassCode, getPack, getProbe, savePack, saveProbe } from '@/lib/db'
import { reportError, track } from '@/firebase'
import { readMeta } from '@/lib/live'
import { awardBadge } from '@/lib/progressStore'
import { BadgeShelf } from '@/components/Badges'
import { PipMemory } from '@/components/PipMemory'
import { rcBool } from '@/config/remote'
import { buildPackFromSource, MAX_NOTES, readPdf, type PdfInput } from '@/ai/syllabus'

type Phase =
  | { kind: 'idle' }
  | { kind: 'building'; topic: string }
  | { kind: 'probing'; topic: string; done: number; total: number }
  | { kind: 'ready'; topic: string; packId: string; classCode: string | null; exam: Question[]; wrong: number; partlyKnown: number }
  /** the pre-test found too few questions Pip does not already know */
  | { kind: 'known'; topic: string }

/**
 * Cache key for a saved pre-test: the Chrome (and so Nano) version plus the probe settings, so
 * changing the probe style or Pip's persona in Remote Config runs a fresh pre-test.
 */
function nanoVersion(): string {
  const m = navigator.userAgent.match(/Chrome\/(\d+)/)
  const persona = rcString('prompt_persona')
  let h = 0
  for (let i = 0; i < persona.length; i++) h = (h * 31 + persona.charCodeAt(i)) | 0
  return `chrome-${m?.[1] ?? 'unknown'}|${rcString('probe_style')}|${h.toString(36)}`
}

export function PickTopic() {
  const { s, d } = useApp()
  const [topic, setTopic] = useState('')
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [useNotes, setUseNotes] = useState(false)
  const [notes, setNotes] = useState('')
  const [pdf, setPdf] = useState<PdfInput | null>(null)
  const fromNotes = useNotes && (notes.trim().length >= 80 || !!pdf)
  const busy = phase.kind === 'building' || phase.kind === 'probing'

  async function prepare(packId: string, name: string, questions: Question[], classCode: string | null) {
    const learner = s.learner ?? 'standin'
    const n = rcNumber('questions_per_exam')
    try {
      // Reuse a saved probe for the same device model when we have one.
      const cached = s.uid && learner === 'device' ? await getProbe(s.uid, packId) : null
      let exam: Question[]
      let wrong: number
      let partlyKnown = 0
      if (cached && cached.nanoModelVersion === nanoVersion()) {
        const keep = new Set(cached.survivingQuestionIds)
        exam = pickExam(questions.filter((q) => keep.has(q.id)), n)
        wrong = exam.length
      } else {
        setPhase({ kind: 'probing', topic: name, done: 0, total: questions.length * rcNumber('samples_per_question') })
        const r = await probe(questions, learner, (done, total) => setPhase({ kind: 'probing', topic: name, done, total }))
        // Strict survivors first; if too few, questions Pip only sometimes got right (never ones it always knew).
        const built = examFromProbe(questions, r.samples, n, learner === 'device' ? rcNumber('ignorance_threshold') : 1)
        exam = built.exam
        partlyKnown = built.partlyKnown
        wrong = exam.filter((q) => majorityVote(r.samples[q.id] ?? []).answer !== ['A', 'B', 'C', 'D'][q.correct]).length
        if (s.uid && learner === 'device' && exam.length >= MIN_EXAM) {
          // Cache the questions this exam uses for this device model.
          void saveProbe(s.uid, packId, {
            survivingQuestionIds: exam.map((q) => q.id),
            nanoModelVersion: nanoVersion(),
          }).catch(() => undefined)
        }
      }
      if (exam.length < MIN_EXAM) {
        track('topic_known', { pack: packId, learner })
        setPhase({ kind: 'known', topic: name })
        return
      }
      track('topic_ready', { pack: packId, exam_size: exam.length, partly_known: partlyKnown })
      setPhase({ kind: 'ready', topic: name, packId, classCode, exam, wrong, partlyKnown })
    } catch (e) {
      console.warn('[pip] getting Pip ready failed', String((e as Error)?.message ?? e))
      reportError(e, { where: 'prepare', learner })
      toast.error(e instanceof PipAIError ? e.friendly : 'Something went wrong getting Pip ready.')
      setPhase({ kind: 'idle' })
    }
  }

  async function onNewTopic(e: React.FormEvent) {
    e.preventDefault()
    const t = topic.trim()
    if (t.length < 3) return
    setPhase({ kind: 'building', topic: t })
    try {
      // Your own notes: questions about your course's specifics, which Pip cannot already know.
      const qs = fromNotes
        ? (await buildPackFromSource(t, { notes: notes.trim() || undefined, pdf: pdf ?? undefined })).questions
        : await buildExam(t)
      if (fromNotes) {
        track('notes_pack', { pdf: !!pdf, chars: notes.trim().length })
        awardBadge('own-notes')
      }
      const packId = `${s.uid ?? 'anon'}-${Date.now().toString(36)}`
      if (s.uid) {
        void savePack(packId, {
          topic: t,
          ownerUid: s.uid,
          classCode: null,
          questions: qs,
          cloudModel: rcString('cloud_model_exam'),
        }).catch(() => undefined)
      }
      await prepare(packId, t, qs, null)
    } catch (err) {
      toast.error(err instanceof PipAIError ? err.friendly : 'Could not write the exam. Try again.')
      setPhase({ kind: 'idle' })
    }
  }

  async function onJoin(e: React.FormEvent) {
    e.preventDefault()
    const c = code.trim().toUpperCase()
    if (c.length < 4) return
    try {
      const found = await findPackByClassCode(c)
      if (!found) {
        toast.error('No class found with that code.')
        return
      }
      // If the teacher is running a Live Teach-off for this class, join it (presence + leaderboard).
      if (rcBool('live_teachoff')) {
        const meta = await readMeta(c, 2500).catch(() => null)
        if (meta?.status === 'live' && meta.packId === found.id) {
          d({ type: 'live', code: c })
          toast.success('You joined a Live Teach-off. Your score shows on the class board.')
          track('teachoff_join', { pack: found.id })
          awardBadge('team-player')
        }
      }
      await prepare(found.id, found.pack.topic, found.pack.questions, c)
    } catch {
      toast.error('Could not join that class. Check the code and your connection.')
    }
  }

  function startTeaching() {
    if (phase.kind !== 'ready') return
    d({ type: 'pack', packId: phase.packId, topic: phase.topic, classCode: phase.classCode, exam: phase.exam, pretestWrong: phase.wrong })
    d({ type: 'go', screen: 'teach' })
  }

  return (
    <div>
      <AnimatePresence mode="wait">
        {phase.kind === 'idle' ? (
          <motion.div key="pick" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Eyebrow>Step 1</Eyebrow>
            <h1 className="mt-2 font-display text-4xl tracking-tight sm:text-5xl">What will you teach Pip?</h1>
            <p className="mt-3 max-w-xl text-ink-2">
              Pick a ready pack, join your class, or name any topic. Pip takes a pre-test first, so the exam only
              covers what Pip does not already know.
            </p>

            <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {PACKS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => prepare(p.id, p.topic, p.questions, null)}
                  disabled={busy}
                  className="group rounded-[var(--radius-card)] border border-line bg-paper p-5 text-left shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
                >
                  <div className="flex items-start justify-between">
                    <span className="text-3xl" aria-hidden>
                      {p.emoji}
                    </span>
                    <span className="font-mono text-[11px] text-ink-3">{p.questions.length} questions</span>
                  </div>
                  <h3 className="mt-4 font-display text-xl">{p.topic}</h3>
                  <p className="mt-1 text-sm text-ink-2">{p.blurb}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent">
                    Teach this <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" />
                  </span>
                </button>
              ))}

              <Card className="flex flex-col p-5">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-accent" />
                  <h3 className="font-display text-xl">New topic</h3>
                </div>
                <p className="mt-1 text-sm text-ink-2">A cloud model writes a fresh exam with tagged misconceptions.</p>
                <form onSubmit={onNewTopic} className="mt-auto flex flex-col gap-2 pt-4">
                  <input
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. How tides work"
                    className="h-10 rounded-lg border border-line bg-paper-2/50 px-3 text-sm outline-none placeholder:text-ink-3 focus:border-ink"
                    maxLength={80}
                  />
                  {rcBool('notes_packs') &&
                    (useNotes ? (
                      <div className="flex flex-col gap-2">
                        <textarea
                          value={notes}
                          onChange={(e) => setNotes(e.target.value.slice(0, MAX_NOTES))}
                          placeholder="Paste your class notes here"
                          className="h-24 resize-none rounded-lg border border-line bg-paper-2/50 px-3 py-2 text-sm outline-none placeholder:text-ink-3 focus:border-ink"
                        />
                        {rcBool('pdf_packs') &&
                          (pdf ? (
                            <span className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-xs">
                              <FileText className="size-3.5 shrink-0 text-ink-3" />
                              <span className="min-w-0 flex-1 truncate">{pdf.name}</span>
                              <button type="button" onClick={() => setPdf(null)} aria-label="Remove PDF" className="text-ink-3 hover:text-ink">
                                <X className="size-3.5" />
                              </button>
                            </span>
                          ) : (
                            <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-3 hover:text-ink">
                              <FileText className="size-3.5" /> or add a PDF of your notes
                              <input
                                type="file"
                                accept="application/pdf"
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0]
                                  e.target.value = ''
                                  if (f) readPdf(f).then(setPdf, (err: Error) => toast.error(err.message))
                                }}
                              />
                            </label>
                          ))}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setUseNotes(true)}
                        className="flex items-center gap-1.5 self-start text-xs text-ink-3 hover:text-ink"
                      >
                        <NotebookPen className="size-3.5" /> Use your own notes
                      </button>
                    ))}
                  <Button type="submit" disabled={topic.trim().length < 3 || (useNotes && !fromNotes && (notes.trim().length > 0 || !!pdf))}>
                    {fromNotes ? 'Build from my notes' : 'Build exam'} <Cloud />
                  </Button>
                </form>
              </Card>
            </div>

            <form onSubmit={onJoin} className="mt-8 flex max-w-md items-center gap-2">
              <div className="relative flex-1">
                <Hash className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="Class code"
                  className="h-10 w-full rounded-full border border-line bg-paper pr-3 pl-9 font-mono text-sm tracking-widest uppercase outline-none placeholder:font-sans placeholder:tracking-normal placeholder:normal-case placeholder:text-ink-3 focus:border-ink"
                  maxLength={8}
                />
              </div>
              <Button type="submit" variant="outline" disabled={code.trim().length < 4}>
                Join class
              </Button>
            </form>
            {rcBool('hall_of_lessons') && (
              <button onClick={() => d({ type: 'go', screen: 'hall' })} className="mt-3 inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
                <Landmark className="size-4" /> Read lessons that made Pip pass in the Hall of lessons
              </button>
            )}

            {rcBool('pip_forgets') && (
              <PipMemory
                busy={busy}
                onReteach={async (packId, name) => {
                  // Built-in packs are bundled; your own packs come from Firestore.
                  const builtIn = PACKS.find((p) => p.id === packId)
                  if (builtIn) return prepare(builtIn.id, builtIn.topic, builtIn.questions, null)
                  try {
                    const pack = await getPack(packId)
                    if (pack) return prepare(packId, pack.topic, pack.questions, pack.classCode)
                  } catch {
                    // fall through
                  }
                  setTopic(name)
                  toast('That topic is not saved. Build it again to re-teach Pip.')
                }}
              />
            )}

            <BadgeShelf />
          </motion.div>
        ) : (
          <motion.div
            key="prep"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mx-auto flex max-w-lg flex-col items-center text-center"
          >
            <Pip mood={phase.kind === 'ready' ? 'sad' : phase.kind === 'known' ? 'happy' : 'thinking'} size={170} />
            {phase.kind === 'building' && (
              <>
                <Eyebrow className="mt-6 flex items-center gap-1.5">
                  <Cloud className="size-3" /> Cloud, ONLY_IN_CLOUD
                </Eyebrow>
                <h2 className="mt-2 font-display text-3xl">Writing Pip's exam</h2>
                <p className="mt-2 text-ink-2">A strong cloud model is writing questions about “{phase.topic}” and tagging common mix-ups.</p>
                <Loader2 className="mt-6 size-5 animate-spin text-ink-3" />
              </>
            )}
            {phase.kind === 'probing' && (
              <>
                <Eyebrow className="mt-6 flex items-center gap-1.5">
                  {s.learner === 'device' ? <Cpu className="size-3" /> : <Cloud className="size-3" />}
                  {s.learner === 'device' ? 'On-device, ONLY_ON_DEVICE' : 'Cloud stand-in'}
                </Eyebrow>
                <h2 className="mt-2 font-display text-3xl">Pip is taking a pre-test</h2>
                <p className="mt-2 text-ink-2">
                  We check what Pip already knows, so the real exam only tests what you teach.
                </p>
                <div className="mt-6 w-full">
                  <Progress value={(phase.done / Math.max(1, phase.total)) * 100} />
                  <p className="mt-1 text-right font-mono text-[11px] text-ink-3">
                    {phase.done} / {phase.total} answers
                  </p>
                </div>
              </>
            )}
            {phase.kind === 'known' && (
              <Card className="mt-6 w-full p-6">
                <Eyebrow>{phase.topic}</Eyebrow>
                <h2 className="mt-2 font-display text-3xl">Pip already knows this one.</h2>
                <p className="mt-2 text-ink-2">
                  In the pre-test Pip got almost every question right without a lesson, so an exam could not tell
                  your teaching from what Pip already knew. Teach from your own notes instead: questions about your
                  class's examples and results are ones Pip cannot know.
                </p>
                <Button
                  size="lg"
                  className="mt-6 w-full"
                  onClick={() => {
                    setTopic(phase.topic)
                    setUseNotes(true)
                    setPhase({ kind: 'idle' })
                  }}
                >
                  <NotebookPen /> Use your own notes
                </Button>
                <button onClick={() => setPhase({ kind: 'idle' })} className="mt-3 text-sm text-ink-3 hover:text-ink">
                  Pick another topic
                </button>
              </Card>
            )}
            {phase.kind === 'ready' && (
              <Card className="mt-6 w-full p-6">
                <Eyebrow>{phase.topic}</Eyebrow>
                <h2 className="mt-2 font-display text-4xl">
                  Pip got <span className="text-accent">{phase.wrong}</span> of {phase.exam.length} wrong.
                </h2>
                <p className="mt-2 text-lg text-ink-2">Teach him.</p>
                {phase.partlyKnown > 0 && (
                  <p className="mt-2 text-sm text-ink-3">
                    Pip half-knew {phase.partlyKnown} of these questions, so a lucky guess is possible there.
                  </p>
                )}
                <Button size="lg" className="mt-6 w-full" onClick={startTeaching}>
                  Start teaching <ArrowRight />
                </Button>
                <button onClick={() => setPhase({ kind: 'idle' })} className="mt-3 text-sm text-ink-3 hover:text-ink">
                  Pick another topic
                </button>
              </Card>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
