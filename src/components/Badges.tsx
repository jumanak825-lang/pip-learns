// Streak pill (header), badge celebration (when earned) and the badge shelf (topic screen).
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Bug, Cpu, Flame, Lock, NotebookPen, Repeat, Rocket, Sprout, Star, Trophy, Users, X, type LucideIcon } from 'lucide-react'
import { BADGES, badgeInfo, currentStreak, dayKey, type BadgeInfo } from '@/lib/progress'
import { onBadgesEarned, useProgress } from '@/lib/progressStore'
import { Pip } from './Pip'
import { Eyebrow } from './ui/card'
import { cn } from '@/lib/utils'

const ICONS: Record<BadgeInfo['icon'], LucideIcon> = {
  sprout: Sprout,
  trophy: Trophy,
  rocket: Rocket,
  repeat: Repeat,
  bug: Bug,
  notebook: NotebookPen,
  cpu: Cpu,
  flame: Flame,
  users: Users,
  star: Star,
}

export function StreakPill() {
  const p = useProgress()
  const days = currentStreak(p, dayKey(new Date()))
  if (days === 0) return null
  return (
    <span
      title={`${days}-day teaching streak`}
      className="inline-flex items-center gap-1 rounded-full bg-pip/30 px-2.5 py-1 text-xs font-semibold text-ink tabular-nums"
    >
      <Flame className="size-3.5 text-accent" /> {days}
      <span className="sr-only"> day streak</span>
    </span>
  )
}

/** Pops up when badges are earned; queues several and shows them one by one. */
export function BadgeCelebration() {
  const [queue, setQueue] = useState<string[]>([])
  useEffect(() => onBadgesEarned((ids) => setQueue((q) => [...q, ...ids])), [])
  const current = queue[0] ? badgeInfo(queue[0]) : undefined
  useEffect(() => {
    if (!current) return
    const t = setTimeout(() => setQueue((q) => q.slice(1)), 4500)
    return () => clearTimeout(t)
  }, [current])
  return (
    <div className="pointer-events-none fixed right-4 bottom-20 z-50 sm:right-6" aria-live="polite">
      <AnimatePresence mode="wait">
        {current && (
          <motion.div
            key={current.id}
            initial={{ opacity: 0, y: 24, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="pointer-events-auto flex w-80 items-center gap-4 rounded-2xl border border-pip-2/50 bg-paper p-4 shadow-[var(--shadow-lift)]"
          >
            <div className="relative">
              <Pip mood="happy" size={56} />
              <BadgeIcon badge={current} earned className="absolute -right-2 -bottom-1 size-8" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium tracking-wide text-accent uppercase">Badge earned</p>
              <p className="font-display text-lg leading-tight">{current.name}</p>
              <p className="text-sm text-ink-2">{current.how}</p>
            </div>
            <button onClick={() => setQueue((q) => q.slice(1))} aria-label="Close" className="self-start text-ink-3 hover:text-ink">
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function BadgeIcon({ badge, earned, className }: { badge: BadgeInfo; earned: boolean; className?: string }) {
  const Icon = earned ? ICONS[badge.icon] : Lock
  return (
    <span
      className={cn(
        'grid place-items-center rounded-full border-2',
        earned ? 'border-pip-2 bg-pip text-ink' : 'border-line bg-paper-2 text-ink-3',
        className,
      )}
    >
      <Icon className="size-1/2" />
    </span>
  )
}

/** Every badge, earned ones in color, with the teaching streak and totals. */
export function BadgeShelf() {
  const p = useProgress()
  const days = currentStreak(p, dayKey(new Date()))
  const earned = new Set(p.badges)
  return (
    <section className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Eyebrow>Your progress</Eyebrow>
          <p className="mt-1 text-sm text-ink-2">
            {p.exams === 0
              ? 'Teach Pip once to start a streak.'
              : `${days > 0 ? `${days}-day streak` : 'Streak paused, teach today to restart it'} · best ${p.bestStreak} · ${p.exams} ${p.exams === 1 ? 'exam' : 'exams'} · ${p.passes} passed`}
          </p>
        </div>
        <p className="text-sm text-ink-3">
          {earned.size} of {BADGES.length} badges
        </p>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {BADGES.map((b) => {
          const has = earned.has(b.id)
          return (
            <li
              key={b.id}
              className={cn('flex items-center gap-3 rounded-xl border p-3', has ? 'border-pip-2/50 bg-pip/10' : 'border-line')}
              title={b.how}
            >
              <BadgeIcon badge={b} earned={has} className="size-10 shrink-0" />
              <div className="min-w-0">
                <p className={cn('text-sm font-medium', !has && 'text-ink-3')}>{b.name}</p>
                <p className="text-xs leading-snug text-ink-3">{b.how}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
