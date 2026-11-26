// Shows when the browser is offline. With Nano on the device, teaching and exams keep working.
import { useSyncExternalStore } from 'react'
import { WifiOff } from 'lucide-react'
import { useApp } from '@/state'

function subscribe(cb: () => void) {
  window.addEventListener('online', cb)
  window.addEventListener('offline', cb)
  return () => {
    window.removeEventListener('online', cb)
    window.removeEventListener('offline', cb)
  }
}

export function OfflinePill() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine)
  const { s } = useApp()
  if (online) return null
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper-2 px-2.5 py-1 text-xs text-ink-2">
      <WifiOff className="size-3.5" />
      {s.learner === 'device' ? 'Offline. Pip still runs on this device.' : 'Offline. Cloud steps will wait.'}
    </span>
  )
}
