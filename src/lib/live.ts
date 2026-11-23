// Live Teach-off (Realtime Database). A teacher starts a live round for a class code; every student
// who joins teaches Pip at the same time, and a projector view shows presence and a live leaderboard.
// Presence uses onDisconnect, so closing a tab marks the student offline right away.
// Students appear under a generated nickname, never their real name. Feature flag: `live_teachoff`.
import { useEffect, useState } from 'react'
import {
  getDatabase,
  onDisconnect,
  onValue,
  ref,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type Database,
} from 'firebase/database'
import { fb, firebaseConfig } from '../firebase'

export interface LiveMeta {
  hostUid: string
  status: 'live' | 'done'
  topic: string
  packId: string
  startedAt: number
}

export interface LivePlayer {
  uid: string
  name: string
  online: boolean
  /** best score so far, -1 before the first exam */
  best: number
  last: number
  attempts: number
  total: number
}

let db: Database | null = null
function rtdb(): Database {
  if (db) return db
  db = getDatabase(fb().app, firebaseConfig.databaseURL)
  return db
}

const path = (code: string, rest = '') => `teachoffs/${code.toUpperCase()}${rest}`

export async function startTeachoff(code: string, meta: Omit<LiveMeta, 'status' | 'startedAt'>): Promise<void> {
  // A new round clears last round's board.
  await set(ref(rtdb(), path(code)), {
    meta: { ...meta, status: 'live', startedAt: serverTimestamp() },
  })
}

export async function endTeachoff(code: string): Promise<void> {
  await update(ref(rtdb(), path(code, '/meta')), { status: 'done' })
}

/** One read of the round's state; null if no round exists. */
export function readMeta(code: string, timeoutMs = 5000): Promise<LiveMeta | null> {
  return new Promise((resolve) => {
    const t = setTimeout(() => {
      off()
      resolve(null)
    }, timeoutMs)
    const off = onValue(
      ref(rtdb(), path(code, '/meta')),
      (snap) => {
        clearTimeout(t)
        off()
        resolve((snap.val() as LiveMeta | null) ?? null)
      },
      () => {
        clearTimeout(t)
        resolve(null)
      },
    )
  })
}

/**
 * Join a live round. Writes presence and keeps it true across reconnects; onDisconnect flips it.
 * Returns a function that leaves the round.
 */
export function joinTeachoff(code: string, uid: string, total: number): () => void {
  const me = ref(rtdb(), path(code, `/players/${uid}`))
  const connected = ref(rtdb(), '.info/connected')
  let first = true
  const off = onValue(connected, (snap) => {
    if (snap.val() !== true) return
    // Order matters: the row must exist before onDisconnect is registered, because the rules
    // validate the disconnect write against the full row.
    const ensureRow = first
      ? // Keep an earlier score if the student rejoins the same round.
        runTransaction(me, (cur: Omit<LivePlayer, 'uid'> | null) =>
          cur ? { ...cur, online: true, total } : { name: nickname(uid), online: true, best: -1, last: -1, attempts: 0, total },
        ).then(() => undefined)
      : update(me, { online: true })
    first = false
    void ensureRow
      .then(() => onDisconnect(me).update({ online: false }))
      .catch((e) => console.warn('[pip] live presence failed', String(e)))
  })
  return () => {
    off()
    void update(me, { online: false }).catch(() => undefined)
  }
}

export async function reportLiveScore(code: string, uid: string, score: number, total: number): Promise<void> {
  await runTransaction(ref(rtdb(), path(code, `/players/${uid}`)), (cur: Omit<LivePlayer, 'uid'> | null) => {
    const base = cur ?? { name: nickname(uid), online: true, best: -1, last: -1, attempts: 0, total }
    return { ...base, last: score, best: Math.max(base.best, score), attempts: base.attempts + 1, total }
  })
}

/** Live subscription for the projector view. */
export function useTeachoff(code: string | null): { meta: LiveMeta | null; players: LivePlayer[]; error: boolean } {
  const [state, setState] = useState<{ meta: LiveMeta | null; players: LivePlayer[]; error: boolean }>({
    meta: null,
    players: [],
    error: false,
  })
  useEffect(() => {
    if (!code) return
    if (import.meta.env.DEV && new URLSearchParams(location.search).get('preview') === 'live') {
      setState(previewBoard())
      return
    }
    return onValue(
      ref(rtdb(), path(code)),
      (snap) => {
        const v = (snap.val() ?? {}) as { meta?: LiveMeta; players?: Record<string, Omit<LivePlayer, 'uid'>> }
        const players = Object.entries(v.players ?? {}).map(([uid, p]) => ({ uid, ...p }))
        setState({ meta: v.meta ?? null, players: rankPlayers(players), error: false })
      },
      () => setState((s) => ({ ...s, error: true })),
    )
  }, [code])
  return state
}

/** Best score first, then fewer attempts (taught it faster), then online first, then name. */
export function rankPlayers(players: LivePlayer[]): LivePlayer[] {
  return [...players].sort(
    (a, b) =>
      b.best - a.best ||
      (a.best >= 0 ? a.attempts - b.attempts : 0) ||
      Number(b.online) - Number(a.online) ||
      a.name.localeCompare(b.name),
  )
}

/** Dev only: a synthetic board for /?preview=live. */
function previewBoard(): { meta: LiveMeta; players: LivePlayer[]; error: boolean } {
  const rows: [string, number, number, boolean][] = [
    ['a1', 11, 3, true], ['a2', 9, 2, true], ['a3', 9, 4, true], ['a4', 7, 2, false],
    ['a5', 5, 1, true], ['a6', -1, 0, true], ['a7', 10, 2, true],
  ]
  const players = rows.map(([uid, best, attempts, online]) => ({ uid, name: nickname(uid), online, best, last: best, attempts, total: 12 }))
  return { meta: { hostUid: 'preview', status: 'live', topic: 'Why things float', packId: 'float', startedAt: Date.now() - 7 * 60000 }, players: rankPlayers(players), error: false }
}

const ADJ = ['Curious', 'Brave', 'Clever', 'Sunny', 'Swift', 'Gentle', 'Bold', 'Witty', 'Calm', 'Lucky', 'Bright', 'Merry']
const ANIMAL = ['Otter', 'Falcon', 'Panda', 'Koala', 'Fox', 'Heron', 'Lynx', 'Puffin', 'Gecko', 'Badger', 'Robin', 'Seal']

/** Stable, friendly nickname from a uid. No personal data ever reaches the projector. */
export function nickname(uid: string): string {
  let h = 2166136261
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619) >>> 0
  return `${ADJ[h % ADJ.length]} ${ANIMAL[(h >>> 8) % ANIMAL.length]}`
}
