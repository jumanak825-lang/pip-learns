// Shows a quiet countdown while cloud calls wait out a per-minute quota.
import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Hourglass } from 'lucide-react'
import { useCooldownUntil } from '@/lib/cooldown'

export function CooldownNotice() {
  const until = useCooldownUntil()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [until])
  const secs = until ? Math.max(1, Math.ceil((until - now) / 1000)) : 0
  return (
    <AnimatePresence>
      {until > 0 && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          className="fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-paper px-4 py-2 text-sm text-ink-2 shadow-[var(--shadow-lift)]"
        >
          <Hourglass className="size-4 text-cloud" />
          The cloud asked Pip to slow down. Carrying on in {secs}s.
        </motion.div>
      )}
    </AnimatePresence>
  )
}
