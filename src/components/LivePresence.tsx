// Keeps a student's presence in a Live Teach-off while they are in the round. Renders a small pill.
import { useEffect } from 'react'
import { Radio } from 'lucide-react'
import { useApp } from '@/state'
import { joinTeachoff } from '@/lib/live'

export function LivePresence() {
  const { s } = useApp()
  const student = !!s.live && s.screen !== 'live' && !!s.uid
  useEffect(() => {
    if (!student || !s.live || !s.uid) return
    return joinTeachoff(s.live, s.uid, s.exam.length)
  }, [student, s.live, s.uid, s.exam.length])
  if (!student) return null
  return (
    <span className="hidden items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent sm:inline-flex">
      <Radio className="size-3.5" /> Live {s.live}
    </span>
  )
}
