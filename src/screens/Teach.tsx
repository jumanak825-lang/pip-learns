// Screen 3: Teach. Lesson editor, voice dictation, Pip raises a hand live while you type.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Camera, GraduationCap, Lightbulb, Loader2, Mic, MicOff } from 'lucide-react'
import { toast } from 'sonner'
import { preparePhoto, readNotesPhoto } from '@/ai/photoNotes'
import { PipAIError } from '@/ai/client'
import { track } from '@/firebase'
import { useApp } from '@/state'
import { Pip, type Mood } from '@/components/Pip'
import { Button } from '@/components/ui/button'
import { Card, Eyebrow, Kbd } from '@/components/ui/card'
import { SourceBadge } from '@/components/SourceBadge'
import { ExtensionClips } from '@/components/ExtensionClips'
import { SavedPhotos } from '@/components/SavedPhotos'
import { savePhoto } from '@/lib/uploads'
import { raiseHand } from '@/ai/raiseHand'
import { rcBool, rcNumber } from '@/config/remote'
import { LinesToFix } from '@/components/TutorMarks'
import { say } from '@/lib/speak'
import { awardBadge } from '@/lib/progressStore'
import { PACKS } from '@/data/packs'
import { splitSentences } from '@/lib/sentences'
import { BookOpen, ChevronDown } from 'lucide-react'
import type { Source } from '@/lib/telemetry'

export function Teach() {
  const { s, d } = useApp()
  const [bubble, setBubble] = useState<{ text: string; source: Source } | null>(null)
  const [mood, setMood] = useState<Mood>('idle')
  const lastAsked = useRef('')
  const words = s.lesson.trim() ? s.lesson.trim().split(/\s+/).length : 0
  const last = s.attempts.at(-1)
  const lastHint = last?.hint ?? null
  const editor = useRef<HTMLTextAreaElement>(null)
  const sourceNotes = PACKS.find((p) => p.id === s.packId)?.notes ?? null
  const round = s.attempts.length + 1
  const [photosVersion, setPhotosVersion] = useState(0)

  // Raise hand: debounce while typing, skip short or unchanged lessons.
  useEffect(() => {
    if (!rcBool('raise_hand')) return
    const lesson = s.lesson.trim()
    if (lesson.split(/\s+/).length < 12 || lesson === lastAsked.current) return
    setMood('idle')
    const t = setTimeout(async () => {
      lastAsked.current = lesson
      setMood('thinking')
      try {
        const r = await raiseHand(s.topic, lesson)
        if (r.data.confused && r.data.question.trim()) {
          setBubble({ text: r.data.question.trim(), source: r.source })
          setMood('confused')
          say(r.data.question.trim())
        } else {
          setBubble(null)
          setMood('happy')
          setTimeout(() => setMood('idle'), 1500)
        }
      } catch {
        setMood('idle')
      }
    }, rcNumber(s.learner === 'device' ? 'raise_hand_debounce_ms' : 'raise_hand_cloud_debounce_ms'))
    return () => clearTimeout(t)
  }, [s.lesson, s.topic, s.learner])

  function goExam() {
    d({ type: 'go', screen: 'exam' })
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div>
        <button onClick={() => d({ type: 'reset-topic' })} className="mb-4 inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink">
          <ArrowLeft className="size-3.5" /> Topics
        </button>
        <Eyebrow>{round === 1 ? 'Your lesson' : `Re-teach, round ${round}`}</Eyebrow>
        <h1 className="mt-2 font-display text-4xl tracking-tight">{s.topic}</h1>
        <p className="mt-2 text-ink-2">
          Explain it like Pip is a curious friend. Pip only knows what you write here.
        </p>

        {lastHint && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            <Card className="mt-6 flex gap-3 border-pip-2/40 bg-pip/15 p-4">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-pip-2" />
              <div className="text-sm">
                <p className="font-medium">{lastHint.gap}</p>
                <p className="mt-1 text-ink-2">{lastHint.question}</p>
              </div>
            </Card>
          </motion.div>
        )}

        {sourceNotes && <SourceNotes notes={sourceNotes} lesson={s.lesson} defaultOpen={round === 1} />}

        {last?.marks && (
          <LinesToFix
            marks={last.marks}
            oldLesson={last.lesson}
            lesson={s.lesson}
            onSelect={(a, b) => {
              const el = editor.current
              if (!el) return
              el.focus()
              el.setSelectionRange(a, b)
            }}
          />
        )}

        {s.uid && rcBool('save_uploads') && <SavedPhotos uid={s.uid} topic={s.topic} version={photosVersion} />}

        <ExtensionClips onAdd={(t) => d({ type: 'lesson', lesson: s.lesson.trim() ? `${s.lesson.trimEnd()}\n\n${t}` : t })} />

        <Card className="mt-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-line bg-paper-2/60 px-4 py-2">
            <span className="font-mono text-[11px] text-ink-3">lesson.txt</span>
            <div className="flex items-center gap-2">
              {rcBool('photo_notes') && (
                <PhotoNotes
                  topic={s.topic}
                  onStart={() => setMood('thinking')}
                  onText={(t, source, photo) => {
                    d({ type: 'lesson', lesson: s.lesson.trim() ? `${s.lesson.trimEnd()}\n\n${t}` : t })
                    setMood('happy')
                    setTimeout(() => setMood('idle'), 1500)
                    setBubble({ text: 'I read your notes. Check them and fix anything I got wrong.', source })
                    awardBadge('own-notes')
                    // Opt-in: keep a copy of the photo in the learner's account.
                    const uid = s.uid
                    if (uid && rcBool('save_uploads')) {
                      toast('Keep a copy of this photo with your lessons?', {
                        duration: 10_000,
                        action: {
                          label: 'Keep',
                          onClick: () =>
                            void savePhoto(uid, s.topic, photo).then(
                              () => {
                                toast.success('Photo saved to your account.')
                                setPhotosVersion((v) => v + 1)
                              },
                              (e: unknown) => toast.error(e instanceof Error ? e.message : 'Could not save the photo.'),
                            ),
                        },
                      })
                    }
                  }}
                  onFail={() => setMood('idle')}
                />
              )}
              {rcBool('voice') && <Dictate onText={(t) => d({ type: 'lesson', lesson: (s.lesson + ' ' + t).trim() })} />}
            </div>
          </div>
          <textarea
            ref={editor}
            value={s.lesson}
            onChange={(e) => d({ type: 'lesson', lesson: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && words >= 15) goExam()
            }}
            placeholder={`Start with the big idea. For example: "${s.topic} comes down to one rule…"`}
            className="ruled min-h-[360px] w-full resize-y bg-transparent px-5 pt-1 pb-0 text-[17px] text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
            spellCheck
            autoFocus
          />
          <div className="flex items-center justify-between border-t border-line px-4 py-3">
            <span className="font-mono text-[11px] tabular-nums text-ink-3">{words} words</span>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-ink-3 sm:inline">
                <Kbd>Ctrl</Kbd> <Kbd>Enter</Kbd>
              </span>
              <Button onClick={goExam} disabled={words < 15}>
                <GraduationCap /> Give Pip the exam
              </Button>
            </div>
          </div>
        </Card>
        {words < 15 && <p className="mt-2 text-xs text-ink-3">Write at least 15 words.</p>}
      </div>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="flex flex-col items-center">
          <AnimatePresence>
            {bubble && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4 }}
                className="relative mb-4 w-full rounded-2xl border border-line bg-paper p-4 shadow-[var(--shadow-lift)]"
              >
                <p className="font-display text-lg leading-snug">{bubble.text}</p>
                <div className="mt-2 flex items-center justify-between">
                  <SourceBadge source={bubble.source} />
                  <button onClick={() => setBubble(null)} className="text-xs text-ink-3 hover:text-ink">
                    Got it
                  </button>
                </div>
                <span className="absolute -bottom-2 left-1/2 size-4 -translate-x-1/2 rotate-45 border-r border-b border-line bg-paper" />
              </motion.div>
            )}
          </AnimatePresence>
          <Pip mood={mood} size={180} />
          <p className="mt-3 text-center text-sm text-ink-3">
            {mood === 'thinking'
              ? 'Pip is reading…'
              : mood === 'confused'
                ? 'Pip raised a hand.'
                : words === 0
                  ? 'Pip is listening.'
                  : 'Keep going. Pip will ask if something is unclear.'}
          </p>
          <div className="mt-6 w-full rounded-xl border border-cloud/20 bg-sky p-4 text-sm text-ink-2">
            <p className="font-medium text-ink">Tips</p>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Name the rule, then say why.</li>
              <li>Give one example and one non-example.</li>
              <li>Say what people often get wrong.</li>
            </ul>
          </div>
        </div>
      </aside>
    </div>
  )
}

// Source notes for packs built from class notes. The learner reads them, then teaches in their own
// words. Copying sentences straight in would make Pip pass without the learner learning, so we nudge.
function SourceNotes({ notes, lesson, defaultOpen }: { notes: string; lesson: string; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  const copied = splitSentences(notes).filter((x) => x.text.length > 30 && lesson.includes(x.text)).length
  return (
    <div className="mt-6 rounded-xl border border-cloud/20 bg-sky">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-left" aria-expanded={open}>
        <span className="flex items-center gap-2 text-sm font-medium">
          <BookOpen className="size-4 text-cloud" /> Class notes: read these, then teach Pip in your own words
        </span>
        <ChevronDown className={`size-4 text-ink-3 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <p className="border-t border-cloud/20 px-4 py-3 text-sm leading-relaxed whitespace-pre-line text-ink-2">{notes}</p>}
      {copied >= 2 && (
        <p className="border-t border-cloud/20 px-4 py-2 text-xs text-accent">
          Some sentences are copied straight from the notes. Pip learns more, and so do you, when you explain it your way.
        </p>
      )}
    </div>
  )
}

// Photo of notes: camera on phones, file picker on laptops. Nano reads it on the device.
function PhotoNotes({
  topic,
  onStart,
  onText,
  onFail,
}: {
  topic: string
  onStart: () => void
  onText: (text: string, source: Source, photo: string) => void
  onFail: () => void
}) {
  const [busy, setBusy] = useState(false)
  async function pick(file: File) {
    setBusy(true)
    onStart()
    try {
      const photo = await preparePhoto(file)
      const r = await readNotesPhoto(topic, photo)
      const text = r.data.text.trim()
      track('photo_notes', { source: r.source, readable: r.data.readable, words: text ? text.split(/\s+/).length : 0 })
      if (!r.data.readable || !text) {
        toast.error('Pip could not read any notes in that photo. Try a closer, brighter shot.')
        onFail()
        return
      }
      onText(text, r.source, photo.data)
    } catch (e) {
      toast.error(e instanceof PipAIError ? e.friendly : 'Could not read that photo.')
      onFail()
    } finally {
      setBusy(false)
    }
  }
  return (
    <label
      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition ${busy ? 'text-ink-3' : 'text-ink-2 hover:bg-paper hover:text-ink'}`}
      aria-disabled={busy}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Camera className="size-3.5" />}
      {busy ? 'Reading…' : 'Photo of notes'}
      <input
        type="file"
        accept="image/jpeg,image/png,image/*"
        capture="environment"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void pick(f)
        }}
      />
    </label>
  )
}

// Voice dictation with the browser's speech recognition. Feature flag: `voice`.
interface SpeechRec {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
}

function Dictate({ onText }: { onText: (t: string) => void }) {
  const Ctor = (globalThis as unknown as { webkitSpeechRecognition?: new () => SpeechRec; SpeechRecognition?: new () => SpeechRec })
  const Rec = Ctor.SpeechRecognition ?? Ctor.webkitSpeechRecognition
  const [on, setOn] = useState(false)
  const rec = useRef<SpeechRec | null>(null)
  if (!Rec) return null
  function toggle() {
    if (on) {
      rec.current?.stop()
      return
    }
    const r = new Rec!()
    r.continuous = true
    r.interimResults = false
    r.lang = 'en-US'
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!
        if (res.isFinal) onText(res[0]!.transcript)
      }
    }
    r.onend = () => setOn(false)
    rec.current = r
    r.start()
    setOn(true)
  }
  return (
    <button
      onClick={toggle}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition ${on ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:bg-paper hover:text-ink'}`}
    >
      {on ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
      {on ? 'Stop' : 'Dictate'}
    </button>
  )
}
