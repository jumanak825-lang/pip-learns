// Pip Live relay. Browsers cannot set HTTP headers on a WebSocket, and the Firebase AI Logic web
// SDK sends no App Check token on Live API sessions, so with App Check enforced the Live API
// cannot be reached from a browser. This relay opens the Live connection for the browser and puts
// the browser's own App Check token and Firebase Auth ID token in real headers.
//
// It holds no secrets: Firebase still verifies every token, so the relay cannot be used to reach
// the Live API without a valid App Check token from Pip. Tokens arrive in the first message (not the
// URL), so they never appear in request logs.
import http from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { handleApi } from './lib/api.mjs'

const PORT = Number(process.env.PORT || 8080)
const UPSTREAM = 'wss://firebasevertexai.googleapis.com/ws/google.firebase.vertexai.v1beta.GenerativeService/BidiGenerateContent'
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://pip-hackathon.web.app,https://pip-hackathon.firebaseapp.com,http://localhost:5173,http://localhost:5174')
  .split(',')
  .map((s) => s.trim())
/** The Live API ends sessions after about 10 to 15 minutes; never hold one longer. */
const MAX_SESSION_MS = 15 * 60_000
/** RELAY_DEBUG=1 logs message kinds and transcripts (never tokens or audio) for local debugging. */
const DEBUG = process.env.RELAY_DEBUG === '1'
function describe(dir, data) {
  if (!DEBUG) return
  let m
  try {
    m = JSON.parse(String(data))
  } catch {
    return console.log(dir, 'binary', data.length)
  }
  const sc = m.serverContent
  const bits = []
  if (m.setup) bits.push('setup')
  if (m.setupComplete) bits.push('setupComplete')
  if (m.realtimeInput) bits.push(m.realtimeInput.audio ? 'audio-in' : m.realtimeInput.text ? `text-in "${m.realtimeInput.text}"` : 'realtime')
  if (m.clientContent) bits.push('clientContent')
  if (sc?.outputTranscription?.text) bits.push(`PROF: ${sc.outputTranscription.text}`)
  if (sc?.inputTranscription?.text) bits.push(`STUDENT: ${sc.inputTranscription.text}`)
  if (sc?.modelTurn) bits.push('model-audio')
  if (sc?.turnComplete) bits.push('turnComplete')
  if (sc?.interrupted) bits.push('interrupted')
  if (m.toolCall) bits.push(`toolCall ${JSON.stringify(m.toolCall).slice(0, 200)}`)
  if (m.toolResponse) bits.push('toolResponse')
  if (bits.length && !(bits.length === 1 && (bits[0] === 'audio-in' || bits[0] === 'model-audio'))) console.log(dir, bits.join(' | '))
}

const server = http.createServer((req, res) => {
  // /api/*: roles, class stats, vector search, reports (lib/api.mjs). Needs FIREBASE_SERVICE_ACCOUNT.
  if (req.url?.startsWith('/api/')) {
    handleApi(req, res, ALLOWED_ORIGINS).catch((e) => {
      console.error('[pip] api crash', e.message)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    })
    return
  }
  res.writeHead(req.url === '/healthz' ? 200 : 404, { 'content-type': 'text/plain' })
  res.end(req.url === '/healthz' ? 'ok' : 'not found')
})

const wss = new WebSocketServer({
  server,
  maxPayload: 4 * 1024 * 1024,
  verifyClient: ({ origin }) => ALLOWED_ORIGINS.includes(origin),
})

wss.on('connection', (client) => {
  let upstream = null
  const queue = []
  const timer = setTimeout(() => client.close(1000, 'Session time limit'), MAX_SESSION_MS)
  const closeBoth = (code = 1000, reason = '') => {
    clearTimeout(timer)
    if (client.readyState === WebSocket.OPEN) client.close(code, reason.slice(0, 120))
    if (upstream && upstream.readyState <= WebSocket.OPEN) upstream.close()
  }

  client.on('message', (data, isBinary) => {
    if (!upstream) {
      // First message: {"pipRelay":{"appCheck":"...","auth":"...","appId":"...","key":"..."}}
      let hello
      try {
        hello = JSON.parse(String(data)).pipRelay
      } catch {
        hello = null
      }
      if (!hello?.appCheck || !hello?.key) return closeBoth(1008, 'Missing relay hello')
      const headers = {
        'X-Firebase-AppCheck': hello.appCheck,
        'x-goog-api-client': 'gl-js/ fire/pip-relay',
        ...(hello.auth ? { Authorization: `Firebase ${hello.auth}` } : {}),
        ...(hello.appId ? { 'X-Firebase-Appid': hello.appId } : {}),
      }
      upstream = new WebSocket(`${UPSTREAM}?key=${encodeURIComponent(hello.key)}`, { headers })
      upstream.on('open', () => {
        for (const [m, b] of queue) upstream.send(m, { binary: b })
        queue.length = 0
      })
      upstream.on('message', (m, b) => {
        describe('<-', m)
        if (client.readyState === WebSocket.OPEN) client.send(m, { binary: b })
      })
      upstream.on('close', (code, reason) => closeBoth(code === 1005 || code === 1006 ? 1000 : code, String(reason)))
      upstream.on('unexpected-response', (_req, res) => closeBoth(1011, `Upstream refused (${res.statusCode})`))
      upstream.on('error', () => closeBoth(1011, 'Upstream error'))
      return
    }
    describe('->', data)
    if (upstream.readyState === WebSocket.OPEN) upstream.send(data, { binary: isBinary })
    else queue.push([data, isBinary])
  })
  client.on('close', () => closeBoth())
  client.on('error', () => closeBoth())
})

server.listen(PORT, () => console.log(`Pip Live relay on :${PORT}`))
