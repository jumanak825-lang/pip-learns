// "Pip forgets" push reminders with Firebase Cloud Messaging. The learner opts in; the token is
// saved on users/{uid}.push, and the daily job (relay/jobs/daily.mjs, GitHub Actions) sends one
// reminder when a topic fades. The service worker (vite.config.ts) shows the notification.
import { useSyncExternalStore } from 'react'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging'
import { fb, track } from '../firebase'
import { rcBool, rcString } from '../config/remote'

const KEY = 'pip.push'

export function vapidKey(): string {
  return rcString('vapid_key') || ((import.meta.env.VITE_VAPID_KEY as string | undefined) ?? '')
}

/** Push needs: the flag, a Web Push key, a browser with push, and the installed service worker. */
export function pushAvailable(): boolean {
  return (
    rcBool('push_reminders') &&
    Boolean(vapidKey()) &&
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    import.meta.env.PROD
  )
}

const listeners = new Set<() => void>()
function read(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on' && Notification.permission === 'granted'
  } catch {
    return false
  }
}
function write(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // optional
  }
  listeners.forEach((l) => l())
}

export function usePushOn(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    read,
    () => false,
  )
}

export async function enablePush(uid: string): Promise<void> {
  if (!(await isSupported())) throw new Error('This browser cannot show reminders.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications are blocked for this site.')
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) throw new Error('Reload the page once, then try again.')
  const token = await getToken(getMessaging(fb().app), { vapidKey: vapidKey(), serviceWorkerRegistration: reg })
  if (!token) throw new Error('Could not turn on reminders.')
  await setDoc(doc(fb().db, 'users', uid), { push: { on: true, token, updatedAt: serverTimestamp() } }, { merge: true })
  write(true)
  track('push_on')
}

export async function disablePush(uid: string): Promise<void> {
  try {
    await deleteToken(getMessaging(fb().app))
  } catch {
    // already gone
  }
  await setDoc(doc(fb().db, 'users', uid), { push: { on: false, token: null, updatedAt: serverTimestamp() } }, { merge: true })
  write(false)
  track('push_off')
}
