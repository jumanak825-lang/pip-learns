// Pip forgets: each topic Pip learned fades over days (forgetting curve). Passing again makes the
// memory last longer. Topics below half strength get a sleepy Pip and a re-teach button.
import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { FORGETTING, fadingTopics, stabilityDays } from '@/lib/progress'
import { useProgress } from '@/lib/progressStore'
import { Pip } from './Pip'
import { PushToggle } from './PushToggle'
import { Eyebrow } from './ui/card'
import { cn } from '@/lib/utils'

export function PipMemory({ onReteach, busy }: { onReteach: (packId: string, topic: string) => void; busy: boolean }) {
  const p = useProgress()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(id)
  }, [])
  const topics = fadingTopics(p, now).slice(0, 6)
  if (topics.length === 0) return null
  const fading = topics.filter((t) => t.strength < FORGETTING)
  return (
    <section className="mt-12">
      <div className="flex items-center gap-4">
        <Pip mood={fading.length ? 'sleepy' : 'happy'} size={64} />
        <div>
          <Eyebrow>Pip&apos;s memory</Eyebrow>
          <p className="mt-1 text-sm text-ink-2">
            {fading.length
              ? `Pip is forgetting ${fading.length === 1 ? `"${fading[0]!.m.topic}"` : `${fading.length} topics`}. A quick re-teach brings it back, and it lasts longer each time.`
              : 'Pip remembers what you taught. Memories fade over days, so come back and re-teach.'}
          </p>
          <div className="mt-2">
            <PushToggle />
          </div>
        </div>
      </div>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {topics.map(({ packId, m, strength }) => {
          const low = strength < FORGETTING
          return (
            <li key={packId} className={cn('rounded-xl border p-3', low ? 'border-accent/30 bg-accent-soft/40' : 'border-line')}>
              <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-medium">{m.topic}</p>
                <span className="font-mono text-xs text-ink-3 tabular-nums">{Math.round(strength * 100)}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-paper-2" role="meter" aria-valuenow={Math.round(strength * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Pip remembers ${m.topic}`}>
                <div className={cn('h-full rounded-full transition-all', low ? 'bg-accent' : 'bg-good')} style={{ width: `${strength * 100}%` }} />
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-ink-3">
                  {m.passes > 0 ? `Passed ${m.passes}x, memory lasts about ${stabilityDays(m)} ${stabilityDays(m) === 1 ? 'day' : 'days'}` : 'Not passed yet'}
                </span>
                {low && (
                  <button
                    disabled={busy}
                    onClick={() => onReteach(packId, m.topic)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline disabled:opacity-50"
                  >
                    <RotateCcw className="size-3" /> Re-teach
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
