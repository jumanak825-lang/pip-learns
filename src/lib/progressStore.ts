// Streaks and badges storage: users/{uid}.progress in Firestore (owner only, works offline through
// Firestore's local cache), with a localStorage copy so the header shows the streak instantly.
import { useSyncExternalStore } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { fb, isConfigured, track } from '../firebase'
import { award, dayKey, EMPTY_PROGRESS, PASS_SHARE, recordExam, rememberTopic, type ExamEvent, type Progress } from './progress'

let uid: string | null = null
let state: Progress = EMPTY_PROGRESS
const listeners = new Set<() => void>()
const earnedListeners = new Set<(ids: string[]) => void>()

const localKey = (u: string) => `pip.progress.${u}`

function emit() {
  listeners.forEach((l) => l())
}

function readLocal(u: string): Progress | null {
  try {
    const v = localStorage.getItem(localKey(u))
    return v ? ({ ...EMPTY_PROGRESS, ...(JSON.parse(v) as Partial<Progress>) } as Progress) : null
  } catch {
    return null
  }
}

function save(next: Progress) {
  state = next
  emit()
  if (!uid) return
  try {
    localStorage.setItem(localKey(uid), JSON.stringify(next))
  } catch {
    // optional copy
  }
  if (isConfigured) {
    void setDoc(doc(fb().db, 'users', uid), { progress: next }, { merge: true }).catch((e) =>
      console.warn('[pip] could not save progress', String(e)),
    )
  }
}

/** Load progress for a user (call on sign-in). Keeps whichever copy has seen more exams. */
export async function loadProgress(u: string): Promise<void> {
  if (uid === u) return
  uid = u
  state = readLocal(u) ?? EMPTY_PROGRESS
  emit()
  if (!isConfigured) return
  try {
    const snap = await getDoc(doc(fb().db, 'users', u))
    const remote = (snap.data()?.progress ?? null) as Progress | null
    if (uid === u && remote && remote.exams >= state.exams) {
      state = { ...EMPTY_PROGRESS, ...remote, badges: [...new Set([...(remote.badges ?? []), ...state.badges])] }
      emit()
    }
  } catch {
    // offline or rules: keep the local copy
  }
}

function announce(earned: string[]) {
  if (earned.length === 0) return
  for (const id of earned) track('badge_earned', { badge: id })
  earnedListeners.forEach((l) => l(earned))
}

export function recordExamProgress(e: ExamEvent, topic?: { packId: string; topic: string }): string[] {
  const { next: afterExam, earned } = recordExam(state, e, dayKey(new Date()))
  const share = e.total > 0 ? e.score / e.total : 0
  // Pip forgets: this exam refreshes Pip's memory of the topic.
  const next = topic ? rememberTopic(afterExam, { ...topic, share, passed: share >= PASS_SHARE }, Date.now()) : afterExam
  save(next)
  track('streak', { days: next.streak })
  announce(earned)
  return earned
}

export function awardBadge(id: string): void {
  const { next, earned } = award(state, id)
  if (earned.length === 0) return
  save(next)
  announce(earned)
}

export function useProgress(): Progress {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** Subscribe to newly earned badges (for the celebration toast). */
export function onBadgesEarned(fn: (ids: string[]) => void): () => void {
  earnedListeners.add(fn)
  return () => earnedListeners.delete(fn)
}
