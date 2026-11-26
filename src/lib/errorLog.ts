// Errors seen in this session, for the "Under the hood" drawer. The free-plan stand-in for the
// Crashlytics console: each error also goes to Analytics (app_error) and to Firestore (errors/).
import { useSyncExternalStore } from 'react'

export interface ErrorRecord {
  id: number
  message: string
  where: string
  at: number
}

/** Cap per session, so a loop cannot flood Firestore. */
export const MAX_REMOTE_PER_SESSION = 20

let seq = 0
let errors: ErrorRecord[] = []
let sentCount = 0
const seen = new Map<string, number>()
const listeners = new Set<() => void>()

/**
 * Add an error. Returns true when it should also go to Firestore and Analytics:
 * the same message at most once a minute, and at most MAX_REMOTE_PER_SESSION in total.
 */
export function addError(message: string, where: string, now = Date.now()): boolean {
  errors = [...errors, { id: ++seq, message, where, at: now }].slice(-50)
  listeners.forEach((l) => l())
  const key = `${where}|${message}`
  const last = seen.get(key)
  if (last !== undefined && now - last < 60_000) return false
  if (sentCount >= MAX_REMOTE_PER_SESSION) return false
  seen.set(key, now)
  sentCount++
  return true
}

/** Tests only. */
export function resetErrors(): void {
  errors = []
  seen.clear()
  sentCount = 0
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useErrors(): ErrorRecord[] {
  return useSyncExternalStore(subscribe, () => errors)
}
