// Pip's small HTTP API (free-plan stand-in for Cloud Functions). Every call needs a valid
// Firebase App Check token and Firebase Auth ID token, checked with the Admin SDK.
import { admin, appCheck, auth } from './admin.mjs'
import { hasGemini } from './gemini.mjs'
import { httpError, processAttempt, setRole, similarGroups, teacherReports } from './work.mjs'

const MAX_BODY = 16 * 1024
const PER_MINUTE = 30
const hits = new Map()

function limited(uid) {
  const now = Date.now()
  const recent = (hits.get(uid) ?? []).filter((t) => now - t < 60_000)
  recent.push(now)
  hits.set(uid, recent)
  if (hits.size > 5000) hits.clear()
  return recent.length > PER_MINUTE
}

function send(res, status, body, cors) {
  res.writeHead(status, { 'content-type': 'application/json', ...cors })
  res.end(JSON.stringify(body))
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(httpError(413, 'body too large'))
        req.destroy()
      } else chunks.push(c)
    })
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {})
      } catch {
        reject(httpError(400, 'bad json'))
      }
    })
    req.on('error', reject)
  })
}

async function caller(req) {
  const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  const ac = String(req.headers['x-firebase-appcheck'] ?? '')
  if (!token || !ac) throw httpError(401, 'missing tokens')
  try {
    await appCheck().verifyToken(ac)
  } catch {
    throw httpError(401, 'App Check token is invalid')
  }
  try {
    return await auth().verifyIdToken(token)
  } catch {
    throw httpError(401, 'sign-in token is invalid')
  }
}

/** Handles /api/* requests. Returns false for other paths. */
export async function handleApi(req, res, allowedOrigins) {
  const url = new URL(req.url, 'http://x')
  if (!url.pathname.startsWith('/api/')) return false
  const origin = req.headers.origin
  const cors = allowedOrigins.includes(origin)
    ? { 'access-control-allow-origin': origin, vary: 'Origin', 'access-control-allow-headers': 'content-type, authorization, x-firebase-appcheck', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '600' }
    : {}
  if (req.method === 'OPTIONS') {
    res.writeHead(origin && cors['access-control-allow-origin'] ? 204 : 403, cors)
    res.end()
    return true
  }
  if (url.pathname === '/api/status') {
    send(res, 200, { admin: Boolean(admin()), gemini: hasGemini() }, cors)
    return true
  }
  try {
    if (!admin()) throw httpError(503, 'server is not configured')
    if (req.method !== 'POST') throw httpError(405, 'use POST')
    const user = await caller(req)
    if (limited(user.uid)) throw httpError(429, 'too many requests')
    const body = await readBody(req)
    let out
    switch (url.pathname) {
      case '/api/role':
        out = await setRole(user.uid, body.role)
        break
      case '/api/attempt':
        out = await processAttempt(user.uid, body.attemptId)
        break
      case '/api/similar':
        out = await similarGroups(user.uid, body.packId)
        break
      case '/api/report':
        if (!hasGemini()) throw httpError(503, 'reports are not configured')
        out = { reports: (await teacherReports(user.uid)).map(({ ownerUid, ...r }) => r) }
        break
      default:
        throw httpError(404, 'not found')
    }
    send(res, 200, out, cors)
  } catch (e) {
    const status = e.status ?? 500
    if (status >= 500) console.error('[pip] api error', url.pathname, e.message)
    send(res, status, { error: status >= 500 && !e.status ? 'server error' : e.message }, cors)
  }
  return true
}
