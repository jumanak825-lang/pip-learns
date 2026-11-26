// Pip's small server on Render (relay/lib/api.mjs): roles, class stats, vector search.
// Free-plan stand-in for Cloud Functions. Every call carries a limited-use App Check token and the
// user's ID token. If the server is asleep, unset or not configured, callers fall back.
import { getLimitedUseToken } from 'firebase/app-check'
import { fb } from '../firebase'
import { rcString } from '../config/remote'
import { liveRelayUrl } from './liveRelay'

/** https base URL of the server: Remote Config `server_url`, env, or the Live relay's host. */
export function serverUrl(): string {
  const explicit = rcString('server_url') || ((import.meta.env.VITE_SERVER_URL as string | undefined) ?? '')
  if (explicit) return explicit.replace(/\/$/, '')
  const relay = liveRelayUrl()
  return relay ? relay.replace(/^ws(s?):\/\//, 'http$1://').replace(/\/$/, '') : ''
}

export interface ServerStatus {
  admin: boolean
  gemini: boolean
}

let status: Promise<ServerStatus> | null = null

/** What the server can do. Cached per page load; a sleeping free instance can take ~50 s to wake. */
export function serverStatus(): Promise<ServerStatus> {
  const base = serverUrl()
  if (!base) return Promise.resolve({ admin: false, gemini: false })
  status ??= fetch(`${base}/api/status`, { signal: AbortSignal.timeout(60_000) })
    .then((r) => (r.ok ? (r.json() as Promise<ServerStatus>) : { admin: false, gemini: false }))
    .catch(() => {
      status = null
      return { admin: false, gemini: false }
    })
  return status
}

export class ServerError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

export async function callServer<T>(path: string, body: Record<string, unknown>, timeoutMs = 60_000): Promise<T> {
  const base = serverUrl()
  if (!base) throw new ServerError('no server', 0)
  const { appCheck, auth } = fb()
  if (!appCheck) throw new ServerError('App Check is not set up', 0)
  const user = auth.currentUser
  if (!user) throw new ServerError('not signed in', 401)
  const [ac, id] = await Promise.all([getLimitedUseToken(appCheck), user.getIdToken()])
  const r = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${id}`, 'x-firebase-appcheck': ac.token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  })
  const json = (await r.json().catch(() => ({}))) as T & { error?: string }
  if (!r.ok) throw new ServerError(json.error ?? `server ${r.status}`, r.status)
  return json
}
