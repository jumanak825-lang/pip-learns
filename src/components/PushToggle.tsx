// "Remind me" switch for Pip forgets push reminders.
import { useState } from 'react'
import { Bell, BellOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { disablePush, enablePush, pushAvailable, usePushOn } from '@/lib/push'
import { useApp } from '@/state'

export function PushToggle() {
  const { s } = useApp()
  const on = usePushOn()
  const [busy, setBusy] = useState(false)
  if (!pushAvailable() || !s.uid) return null
  const uid = s.uid

  async function toggle() {
    setBusy(true)
    try {
      if (on) {
        await disablePush(uid)
        toast.success('Reminders off.')
      } else {
        await enablePush(uid)
        toast.success('Pip will remind you when it starts to forget.')
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not change reminders.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      onClick={() => void toggle()}
      disabled={busy}
      className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs text-ink-2 transition hover:text-ink disabled:opacity-50"
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : on ? <BellOff className="size-3.5" /> : <Bell className="size-3.5" />}
      {on ? 'Stop reminders' : 'Remind me when Pip forgets'}
    </button>
  )
}
