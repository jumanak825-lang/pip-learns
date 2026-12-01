// Firebase bootstrap. One place that wires every Firebase product Pip uses.
import { initializeApp, type FirebaseApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check'
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai'
import {
  getAuth,
  connectAuthEmulator,
  signInAnonymously,
  GoogleAuthProvider,
  linkWithPopup,
  signInWithCredential,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
  addDoc,
  collection,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore'
import { addError } from './lib/errorLog'
import { getRemoteConfig, fetchAndActivate, type RemoteConfig } from 'firebase/remote-config'
import { getAnalytics, isSupported as analyticsSupported, logEvent, type Analytics } from 'firebase/analytics'
import { getPerformance, trace as perfTrace, type FirebasePerformance } from 'firebase/performance'
import { breadcrumbs, getCrashlytics, log as crashLog, recordError, type Crashlytics } from 'firebase/crashlytics'
import { REMOTE_DEFAULTS } from './config/remoteDefaults'

/** Shown in Crashlytics so errors can be tied to a release. Keep in step with package.json. */
export const APP_VERSION = '0.3.0'

const env = import.meta.env
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID as string | undefined,
  // Realtime Database (Live Teach-off). Defaults to the project's default instance.
  databaseURL:
    (env.VITE_FIREBASE_DATABASE_URL as string | undefined) ||
    (env.VITE_FIREBASE_PROJECT_ID ? `https://${env.VITE_FIREBASE_PROJECT_ID as string}-default-rtdb.firebaseio.com` : undefined),
}

export const isConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId)
const isLocalhost = typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname)
const useEmulators = env.VITE_USE_EMULATORS === 'true'

export interface Services {
  app: FirebaseApp
  appCheck: AppCheck | null
  ai: AI
  auth: Auth
  db: Firestore
  rc: RemoteConfig
  analytics: Analytics | null
  perf: FirebasePerformance | null
  crash: Crashlytics | null
}

let services: Services | null = null

/** Resolves once Remote Config has fetched (or failed to), so flags like minimum_version are fresh. */
let rcReadyResolve: (p: Promise<void>) => void = () => undefined
export const rcReady: Promise<void> = new Promise((r) => {
  rcReadyResolve = (p) => void p.then(r)
})

export function fb(): Services {
  if (services) return services
  if (!isConfigured) throw new Error('Firebase is not configured. Copy .env.example to .env.local.')

  const app = initializeApp(firebaseConfig)

  // App Check. Debug token on localhost only; reCAPTCHA Enterprise in production.
  let appCheck: AppCheck | null = null
  // A fixed token in .env.local (never committed) lets every local browser share one registered token.
  if (isLocalhost) {
    const fixed = (env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined)?.trim()
    ;(self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }).FIREBASE_APPCHECK_DEBUG_TOKEN = fixed || true
  }
  const siteKey = env.VITE_RECAPTCHA_SITE_KEY as string | undefined
  if (siteKey) {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    })
  }


  const auth = getAuth(app)
  // AI Logic after Auth: the AI service picks up Auth when it is created, and only then sends the
  // user's ID token. AI Logic's authenticated-users mode rejects calls without it (401).
  // AI Logic uses the standard (cached, about 1 h) App Check token. A pre-test makes dozens of calls in
  // seconds; a limited-use token per call means a reCAPTCHA check per call, which reCAPTCHA scores as a
  // bot, and one refusal makes the SDK block App Check for 24 hours. Limited-use tokens (replay
  // protection) stay on the rare calls: the Live relay and the server (lib/liveRelay.ts, lib/server.ts).
  // Set VITE_AI_LIMITED_USE=1 at build time to use them for AI Logic too.
  const ai = getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: import.meta.env.VITE_AI_LIMITED_USE === '1' })
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })
  if (useEmulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }

  const rc = getRemoteConfig(app)
  rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 3_600_000
  rc.defaultConfig = REMOTE_DEFAULTS

  let perf: FirebasePerformance | null = null
  try {
    perf = getPerformance(app)
  } catch {
    perf = null
  }

  // Crashlytics for web (public preview): uncaught errors are captured automatically; handled
  // failures go through reportError(). Breadcrumbs add recent fetches and clicks to each report.
  // It needs the Blaze plan: on the free plan every report is refused (403) and fills the console with
  // errors, so it only starts when VITE_CRASHLYTICS=1. Errors always reach the free stand-in below.
  let crash: Crashlytics | null = null
  if (import.meta.env.VITE_CRASHLYTICS === '1') try {
    crash = getCrashlytics(app, {
      appVersion: APP_VERSION,
      features: [breadcrumbs()],
      customAttributes: { env: import.meta.env.DEV ? 'dev' : 'prod' },
    })
  } catch (e) {
    console.warn('[pip] Crashlytics unavailable', String(e))
  }

  services = { app, appCheck, ai, auth, db, rc, analytics: null, perf, crash }
  installErrorHandlers()

  void analyticsSupported().then((ok) => {
    if (ok && services && firebaseConfig.measurementId) services.analytics = getAnalytics(app)
  })
  rcReadyResolve(fetchAndActivate(rc).then(() => undefined, () => undefined))

  return services
}

// One shared sign-in. Two parallel signInAnonymously() calls (e.g. React StrictMode running an
// effect twice) would create two users, and the app would hold the wrong uid.
let signingIn: Promise<User> | null = null

export function ensureSignedIn(): Promise<User> {
  if (signingIn) return signingIn
  const { auth } = fb()
  signingIn = (async () => {
    await auth.authStateReady()
    return auth.currentUser ?? (await signInAnonymously(auth)).user
  })()
  signingIn.catch(() => {
    signingIn = null
  })
  return signingIn
}

export function track(name: string, params: Record<string, string | number | boolean> = {}): void {
  try {
    const a = services?.analytics
    if (a) logEvent(a, name, params)
  } catch {
    // analytics must never break the app
  }
}

/**
 * Upgrade the anonymous account to Google. Linking keeps the same uid, so every saved attempt,
 * probe and class stays with the user. If that Google account already has a Pip account, sign in
 * to it instead (this device's anonymous progress stays behind; the caller tells the user).
 */
export async function upgradeToGoogle(): Promise<{ user: User; switched: boolean }> {
  const { auth } = fb()
  const current = auth.currentUser ?? (await ensureSignedIn())
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    const cred = await linkWithPopup(current, provider)
    track('sign_in_google', { linked: true })
    return { user: cred.user, switched: false }
  } catch (e) {
    const code = (e as { code?: string }).code
    if (code === 'auth/credential-already-in-use') {
      const existing = GoogleAuthProvider.credentialFromError(e as never)
      if (existing) {
        const cred = await signInWithCredential(auth, existing)
        signingIn = Promise.resolve(cred.user)
        track('sign_in_google', { linked: false })
        return { user: cred.user, switched: true }
      }
    }
    throw e
  }
}

/** Sign out of Google and start a fresh anonymous session. */
export async function signOutToGuest(): Promise<User> {
  const { auth } = fb()
  await signOut(auth)
  signingIn = null
  return ensureSignedIn()
}

/**
 * Report a handled error. Never throws. Goes to Crashlytics when the project has it (Blaze), and
 * always to the free stand-in: the Under the hood drawer, an Analytics app_error event, and a
 * Firestore errors/ doc (write-only for clients, deduped and capped per session).
 */
export function reportError(e: unknown, attrs: Record<string, string | number | boolean> = {}): void {
  try {
    const c = services?.crash
    if (c) recordError(c, e instanceof Error ? e : new Error(String(e)), attrs)
  } catch {
    // reporting must never break the app
  }
  try {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 300)
    const where = String(attrs.stage ?? attrs.where ?? 'app').slice(0, 40)
    if (!addError(message, where)) return
    track('app_error', { where, message: message.slice(0, 100), version: APP_VERSION })
    const s = services
    const uid = s?.auth.currentUser?.uid
    if (!s || !uid) return
    const stack = e instanceof Error ? (e.stack ?? '').slice(0, 1500) : ''
    const extra: Record<string, string> = {}
    for (const [k, v] of Object.entries(attrs).slice(0, 8)) extra[k.slice(0, 40)] = String(v).slice(0, 300)
    void addDoc(collection(s.db, 'errors'), {
      uid,
      where,
      message,
      stack,
      attrs: extra,
      version: APP_VERSION,
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      createdAt: serverTimestamp(),
    }).catch(() => undefined)
  } catch {
    // reporting must never break the app
  }
}

let globalHandlers = false
/** Catch uncaught errors and promise rejections (what Crashlytics would catch on its own). */
export function installErrorHandlers(): void {
  if (globalHandlers || typeof window === 'undefined') return
  globalHandlers = true
  window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, { where: 'uncaught' }))
  window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, { where: 'promise' }))
}

/** A breadcrumb log line for Crashlytics. */
export function crashNote(message: string, attrs: Record<string, string | number | boolean> = {}): void {
  try {
    const c = services?.crash
    if (c) crashLog(c, message, attrs)
  } catch {
    // optional
  }
}

/** Wrap async work in a Performance Monitoring custom trace. */
export async function traced<T>(name: string, fn: () => Promise<T>, attrs: Record<string, string> = {}): Promise<T> {
  const perf = services?.perf
  if (!perf) return fn()
  const t = perfTrace(perf, name)
  for (const [k, v] of Object.entries(attrs)) t.putAttribute(k, v.slice(0, 100))
  t.start()
  try {
    return await fn()
  } finally {
    t.stop()
  }
}
