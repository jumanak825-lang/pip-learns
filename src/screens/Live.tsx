// Projector view for a Live Teach-off (Realtime Database). Big class code, who is online,
// and a leaderboard that reorders itself as students' Pips finish exams.
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Maximize2, Radio, Square, Trophy, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { Pip } from '@/components/Pip'
import { Button } from '@/components/ui/button'
import { Card, Eyebrow } from '@/components/ui/card'
import { endTeachoff, useTeachoff } from '@/lib/live'
import { track } from '@/firebase'
import { cn } from '@/lib/utils'

const PASS = 0.75

export function Live() {
  const { s, d } = useApp()
  const code = s.live
  const { meta, players, error } = useTeachoff(code)
  const root = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  if (!code) return null
  const online = players.filter((p) => p.online).length
  const done = players.filter((p) => p.best >= 0)
  const passed = done.filter((p) => p.total > 0 && p.best / p.total >= PASS).length
  const avg = done.length ? done.reduce((n, p) => n + p.best / Math.max(1, p.total), 0) / done.length : 0
  const exams = players.reduce((n, p) => n + p.attempts, 0)
  const live = meta?.status === 'live'
  const mins = meta?.startedAt ? Math.max(0, Math.floor((now - meta.startedAt) / 60000)) : 0

  async function stop() {
    if (!code) return
    try {
      await endTeachoff(code)
      track('teachoff_end', { players: players.length, exams })
    } catch {
      toast.error('Could not end the round.')
    }
  }

  return (
    <div ref={root} className="bg-paper">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => {
            d({ type: 'live', code: null })
            d({ type: 'go', screen: 'teacher' })
          }}
          className="inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink"
        >
          <ArrowLeft className="size-3.5" /> Classes
        </button>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={() => void root.current?.requestFullscreen?.()}>
            <Maximize2 /> Projector
          </Button>
          {live && (
            <Button variant="outline" size="sm" onClick={() => void stop()}>
              <Square /> End round
            </Button>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-8 lg:grid-cols-[360px_1fr]">
        <aside className="space-y-6">
          <div>
            <Eyebrow className="flex items-center gap-2">
              {live ? (
                <>
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-accent" />
                  </span>
                  Live Teach-off · {mins} min
                </>
              ) : (
                'Round over'
              )}
            </Eyebrow>
            <h1 className="mt-2 font-display text-4xl tracking-tight">{meta?.topic ?? '…'}</h1>
          </div>
          <Card className="p-6 text-center">
            <p className="text-sm text-ink-2">Join with class code</p>
            <p className="mt-2 font-mono text-6xl tracking-[0.18em]">{code}</p>
            <p className="mt-3 text-xs text-ink-3">{location.host}</p>
          </Card>
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat icon={<Users className="size-4" />} label="online" value={online} />
            <Stat icon={<Radio className="size-4" />} label="exams" value={exams} />
            <Stat icon={<Trophy className="size-4" />} label="passed" value={passed} />
          </div>
          <div className="flex items-center gap-4">
            <Pip mood={avg >= PASS ? 'happy' : done.length ? 'thinking' : 'idle'} size={110} />
            <p className="text-sm text-ink-2">
              {done.length === 0
                ? 'Waiting for the first exam. Pip only knows what your class teaches it.'
                : `Class average ${Math.round(avg * 100)}%. ${passed} of ${done.length} Pips passed.`}
            </p>
          </div>
          {error && <p className="text-sm text-bad">Lost the live connection. It will reconnect on its own.</p>}
        </aside>

        <section>
          <Eyebrow className="mb-3">Leaderboard</Eyebrow>
          {players.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line p-10 text-center text-ink-3">
              No one here yet. Ask your class to open Pip and join with the code.
            </p>
          ) : (
            <ol className="space-y-2">
              <AnimatePresence initial={false}>
                {players.map((p, i) => {
                  const pct = p.best >= 0 && p.total ? p.best / p.total : 0
                  return (
                    <motion.li
                      key={p.uid}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                      className={cn(
                        'relative overflow-hidden rounded-xl border border-line bg-paper px-4 py-3',
                        !p.online && 'opacity-55',
                      )}
                    >
                      <motion.span
                        className={cn('absolute inset-y-0 left-0', pct >= PASS ? 'bg-good-soft' : 'bg-accent-soft')}
                        initial={false}
                        animate={{ width: `${pct * 100}%` }}
                        transition={{ duration: 0.6 }}
                      />
                      <div className="relative flex items-center gap-3">
                        <span className="w-6 font-mono text-sm text-ink-3 tabular-nums">{i + 1}</span>
                        <span className={cn('size-2 rounded-full', p.online ? 'bg-good' : 'bg-line')} aria-label={p.online ? 'online' : 'offline'} />
                        <span className="flex-1 font-medium">{p.name}</span>
                        <span className="text-xs text-ink-3">
                          {p.attempts === 0 ? 'teaching…' : `${p.attempts} ${p.attempts === 1 ? 'exam' : 'exams'}`}
                        </span>
                        <span className="w-16 text-right font-display text-2xl tabular-nums">
                          {p.best >= 0 ? (
                            <>
                              {p.best}
                              <span className="text-sm text-ink-3">/{p.total}</span>
                            </>
                          ) : (
                            <span className="text-sm text-ink-3">-</span>
                          )}
                        </span>
                      </div>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ol>
          )}
          <p className="mt-3 text-xs text-ink-3">Students show up under a nickname. Lessons stay private.</p>
        </section>
      </div>
    </div>
  )
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <Card className="p-3">
      <span className="mx-auto flex w-fit text-ink-3">{icon}</span>
      <motion.p key={value} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="mt-1 font-display text-3xl tabular-nums">
        {value}
      </motion.p>
      <p className="text-xs text-ink-3">{label}</p>
    </Card>
  )
}
