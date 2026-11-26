// Firebase Admin SDK, set up from the FIREBASE_SERVICE_ACCOUNT environment variable (the JSON key,
// as plain JSON or base64). Never committed: it lives only in Render's and GitHub's secret settings.
// Without it the server still relays the Live viva; the /api routes answer 503 "not configured".
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAppCheck } from 'firebase-admin/app-check'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

let app = null
let tried = false

export function readServiceAccount(raw = process.env.FIREBASE_SERVICE_ACCOUNT) {
  if (!raw || !raw.trim()) return null
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8')
  const json = JSON.parse(text)
  if (!json.project_id || !json.client_email || !json.private_key) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing fields')
  return json
}

/** The Admin app, or null when no service account is set. */
export function admin() {
  if (app || tried) return app
  tried = true
  try {
    const sa = readServiceAccount()
    if (!sa) return null
    app = getApps()[0] ?? initializeApp({ credential: cert(sa), projectId: sa.project_id })
  } catch (e) {
    console.error('[pip] service account could not be read:', e.message)
    app = null
  }
  return app
}

export const db = () => getFirestore(admin())
export const auth = () => getAuth(admin())
export const appCheck = () => getAppCheck(admin())
export const messaging = () => getMessaging(admin())
export const projectId = () => admin()?.options.projectId ?? null
