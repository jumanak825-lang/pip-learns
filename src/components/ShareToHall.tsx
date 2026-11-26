// Share a lesson that made Pip pass to the Hall of lessons, after an AI moderation check.
import { useState } from 'react'
import { Check, Landmark, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { moderateLesson } from '@/ai/moderate'
import { PipAIError } from '@/ai/client'
import { shareToHall } from '@/lib/db'
import { nickname } from '@/lib/live'
import { track } from '@/firebase'
import { useApp } from '@/state'
import { Button } from './ui/button'
import { Card, Eyebrow } from './ui/card'

export function ShareToHall({ lesson, score, total }: { lesson: string; score: number; total: number }) {
  const { s, d } = useApp()
  const [state, setState] = useState<'idle' | 'checking' | 'shared' | { rejected: string }>('idle')
  if (!s.uid || !s.packId) return null

  async function share() {
    if (!s.uid || !s.packId) return
    setState('checking')
    try {
      const m = await moderateLesson(s.topic, lesson)
      track('hall_moderation', { ok: m.ok })
      if (!m.ok) {
        setState({ rejected: m.reason })
        return
      }
      await shareToHall({ uid: s.uid, packId: s.packId, topic: s.topic, lesson: lesson.trim(), score, total, nickname: nickname(s.uid), moderated: true })
      track('hall_shared', { pack: s.packId, score, total })
      setState('shared')
    } catch (e) {
      setState('idle')
      toast.error(e instanceof PipAIError ? e.friendly : 'Could not share the lesson right now.')
    }
  }

  return (
    <Card className="flex flex-wrap items-center gap-4 p-5">
      <span className="grid size-10 place-items-center rounded-full bg-pip text-ink">
        <Landmark className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <Eyebrow>Hall of lessons</Eyebrow>
        <p className="mt-1 text-sm text-ink-2">
          {state === 'shared'
            ? `Shared as ${nickname(s.uid)}. Other learners can now read how you taught Pip.`
            : typeof state === 'object'
              ? state.rejected
              : `Your lesson taught Pip ${score} of ${total}. Share it so others can learn from it. It appears under the nickname ${nickname(s.uid)}.`}
        </p>
      </div>
      {state === 'shared' ? (
        <Button variant="ghost" onClick={() => d({ type: 'go', screen: 'hall' })}>
          <Check /> See the Hall
        </Button>
      ) : (
        <Button variant="outline" onClick={() => void share()} disabled={state === 'checking'}>
          {state === 'checking' ? <Loader2 className="animate-spin" /> : <Landmark />}
          {state === 'checking' ? 'Checking…' : typeof state === 'object' ? 'Try again' : 'Share'}
        </Button>
      )}
    </Card>
  )
}
