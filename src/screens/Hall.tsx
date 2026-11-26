// Hall of lessons: lessons that made Pip pass, shared by learners (moderated, nicknames only).
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Landmark, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { Card, Eyebrow } from '@/components/ui/card'
import { listHall, removeFromHall, type HallLesson } from '@/lib/db'
import { cn } from '@/lib/utils'

export function Hall() {
  const { s, d } = useApp()
  const [items, setItems] = useState<{ id: string; h: HallLesson; at: number }[] | null>(null)
  const [topic, setTopic] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)

  useEffect(() => {
    listHall()
      .then(setItems)
      .catch((e) => {
        console.warn('[pip] could not load the Hall', String(e))
        setItems([])
      })
  }, [])

  const topics = useMemo(() => [...new Set((items ?? []).map((x) => x.h.topic))], [items])
  const shown = (items ?? []).filter((x) => !topic || x.h.topic === topic)

  return (
    <div>
      <button onClick={() => d({ type: 'go', screen: 'topic' })} className="mb-4 inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft className="size-3.5" /> Topics
      </button>
      <Eyebrow className="flex items-center gap-2">
        <Landmark className="size-3.5" /> Hall of lessons
      </Eyebrow>
      <h1 className="mt-2 font-display text-4xl tracking-tight">Lessons that made Pip pass</h1>
      <p className="mt-2 max-w-xl text-ink-2">
        Shared by learners after a safety check, under nicknames. Read how someone else explained it, then teach Pip your
        own way.
      </p>

      {topics.length > 1 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {[null, ...topics].map((t) => (
            <button
              key={t ?? 'all'}
              onClick={() => setTopic(t)}
              className={cn('rounded-full border px-3 py-1 text-sm', topic === t ? 'border-ink bg-ink text-paper' : 'border-line text-ink-2 hover:text-ink')}
            >
              {t ?? 'All topics'}
            </button>
          ))}
        </div>
      )}

      {items === null ? (
        <p className="mt-8 flex items-center gap-2 text-ink-3">
          <Loader2 className="size-4 animate-spin" /> Loading lessons…
        </p>
      ) : shown.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-line p-10 text-center text-ink-3">
          No shared lessons yet. When Pip passes your exam, you can share your lesson here.
        </p>
      ) : (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {shown.map(({ id, h, at }) => {
            const expanded = open === id
            return (
              <li key={id}>
                <Card className="flex h-full flex-col p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-ink-3">{h.topic}</p>
                      <p className="font-medium">{h.nickname}</p>
                    </div>
                    <span className="rounded-full bg-good-soft px-2.5 py-0.5 font-mono text-xs text-good tabular-nums">
                      {h.score}/{h.total}
                    </span>
                  </div>
                  <p className={cn('mt-3 flex-1 text-sm leading-relaxed whitespace-pre-line text-ink-2', !expanded && 'line-clamp-4')}>{h.lesson}</p>
                  <div className="mt-3 flex items-center justify-between text-xs text-ink-3">
                    <button onClick={() => setOpen(expanded ? null : id)} className="font-medium text-accent hover:underline">
                      {expanded ? 'Show less' : 'Read the lesson'}
                    </button>
                    <span className="flex items-center gap-3">
                      {at > 0 && new Date(at).toLocaleDateString()}
                      {h.uid === s.uid && (
                        <button
                          onClick={async () => {
                            try {
                              await removeFromHall(id)
                              setItems((xs) => (xs ?? []).filter((x) => x.id !== id))
                              toast.success('Removed from the Hall.')
                            } catch {
                              toast.error('Could not remove it.')
                            }
                          }}
                          className="inline-flex items-center gap-1 hover:text-bad"
                          aria-label="Remove my lesson"
                        >
                          <Trash2 className="size-3" /> Remove
                        </button>
                      )}
                    </span>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
