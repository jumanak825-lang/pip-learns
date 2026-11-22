// Shared "cloud is cooling down" signal. Set when the cloud quota says "retry in N seconds",
// so the UI can tell the user Pip is pausing instead of looking stuck.
// The snapshot only changes in setCooldown and in its own timer, never by reading the clock
// inside getSnapshot, so React always sees a stable value (no render loops).
import { useSyncExternalStore } from 'react'

let until = 0
let snapshot = 0
let timer: ReturnType<typeof setTimeout> | null = null
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

export function setCooldown(ms: number) {
  const next = Date.now() + ms
  if (next <= until) return
  until = next
  snapshot = until
  emit()
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    snapshot = 0
    emit()
  }, ms + 50)
}

export function cooldownLeft(): number {
  return Math.max(0, until - Date.now())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** The cooldown end time (ms epoch), or 0 when the cloud is not cooling down. */
export function useCooldownUntil(): number {
  return useSyncExternalStore(subscribe, () => snapshot)
}
