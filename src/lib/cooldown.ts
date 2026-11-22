// Shared "cloud is cooling down" signal. Set when the cloud quota says "retry in N seconds",
// so the UI can tell the user Pip is pausing instead of looking stuck.
import { useSyncExternalStore } from 'react'

let until = 0
const listeners = new Set<() => void>()

export function setCooldown(ms: number) {
  until = Math.max(until, Date.now() + ms)
  listeners.forEach((l) => l())
  setTimeout(() => listeners.forEach((l) => l()), ms + 50)
}

export function cooldownLeft(): number {
  return Math.max(0, until - Date.now())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Returns the cooldown end time (ms epoch), or 0 when the cloud is not cooling down. */
export function useCooldownUntil(): number {
  return useSyncExternalStore(subscribe, () => (until > Date.now() ? until : 0))
}
