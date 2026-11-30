// Shared runner for every Pip AI call.
// One model instance per job. Every call: validates JSON with zod (retry once), reads
// inferenceSource, logs the Analytics `pip_call` event, wraps in a Performance trace.
import {
  getGenerativeModel,
  InferenceMode,
  type EnhancedGenerateContentResponse,
  type GenerativeModel,
  type Part,
  type Schema,
  type Tool,
  type ToolConfig,
} from 'firebase/ai'
import type { ZodType } from 'zod'
import { toast } from 'sonner'
import { ensureSignedIn, fb, reportError, track, traced } from '../firebase'
import { recordCall, type Source, type Stage } from '../lib/telemetry'
import { cooldownLeft, setCooldown } from '../lib/cooldown'
import { sleep } from '../lib/utils'
import { rateLimitDelay } from './rateLimit'
import { nanoReady } from './nano'
import { rcNumber } from '../config/remote'

export { InferenceMode }
export type Mode = (typeof InferenceMode)[keyof typeof InferenceMode]

export interface ModelSpec {
  /** unique key per job so each job gets its own instance */
  key: string
  mode: Mode
  cloudModel: string
  system?: string
  /** omitted for tool calls: tools and a response schema do not mix */
  schema?: Schema
  /** "application/json", "text/x.enum", or "text/plain" for tool calls */
  mime: 'application/json' | 'text/x.enum' | 'text/plain'
  thinkingBudget?: number
  temperature?: number
  /** Cloud-only tools: function calling, code execution, Google Search, URL context. */
  tools?: Tool[]
  toolConfig?: ToolConfig
  /** extra cloud generationConfig fields, e.g. responseModalities + speechConfig for Gemini TTS */
  generation?: Record<string, unknown>
  /** the model has its own quota (e.g. TTS), so it skips the shared per-minute pacing */
  ownQuota?: boolean
  /** on-device session must accept images (photo of notes) */
  imageInput?: boolean
  /** one attempt only: no 429 waits, no retry (the caller has its own fallback, e.g. Pip's voice) */
  failFast?: boolean
}

const cache = new Map<string, GenerativeModel>()

/** Dev only: raw model replies, read by automated tests through window.__pip.rawLog. */
export const rawLog: { stage: Stage; source: Source; text: string }[] = []

export function modelFor(spec: ModelSpec): GenerativeModel {
  const cacheKey = JSON.stringify([spec.key, spec.mode, spec.cloudModel, spec.system ?? '', spec.thinkingBudget ?? 0, spec.temperature ?? null, !!spec.imageInput])
  const hit = cache.get(cacheKey)
  if (hit) return hit
  const model = getGenerativeModel(fb().ai, {
    mode: spec.mode,
    inCloudParams: {
      model: spec.cloudModel,
      ...(spec.system ? { systemInstruction: spec.system } : {}),
      ...(spec.tools ? { tools: spec.tools } : {}),
      ...(spec.toolConfig ? { toolConfig: spec.toolConfig } : {}),
      generationConfig: {
        ...(spec.schema ? { responseMimeType: spec.mime, responseSchema: spec.schema } : {}),
        ...(spec.temperature !== undefined ? { temperature: spec.temperature } : {}),
        ...(spec.thinkingBudget !== undefined ? { thinkingConfig: { thinkingBudget: spec.thinkingBudget } } : {}),
        ...(spec.generation ?? {}),
      },
    },
    onDeviceParams: {
      createOptions: {
        expectedInputs: spec.imageInput
          ? [{ type: 'text', languages: ['en'] }, { type: 'image' }]
          : [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        ...(spec.system
          ? { initialPrompts: [{ role: 'system', content: [{ type: 'text', value: spec.system }] }] }
          : {}),
      },
      ...(spec.schema ? { promptOptions: { responseConstraint: spec.schema } } : {}),
    },
  })
  cache.set(cacheKey, model)
  return model
}

export class PipAIError extends Error {
  constructor(
    message: string,
    readonly friendly: string,
  ) {
    super(message)
  }
}

export interface CallResult<T> {
  data: T
  source: Source
  ms: number
}

const TRACE_BY_STAGE: Partial<Record<Stage, string>> = {
  build_exam: 'exam_build_cloud',
  hint: 'hint_cloud',
  tutor_tools: 'tutor_tools_cloud',
  verify_keys: 'verify_keys_cloud',
  syllabus: 'syllabus_cloud',
}

function parse<T>(text: string, mime: ModelSpec['mime'], zod: ZodType<T>): T {
  let value: unknown = text.trim()
  if (mime === 'text/plain') {
    value = lastJson(String(value))
  } else if (mime === 'application/json') {
    const s = String(value).replace(/^```(?:json)?\s*|\s*```$/g, '')
    value = JSON.parse(s)
  } else {
    value = String(value).replace(/^"|"$/g, '')
  }
  return zod.parse(value)
}

/**
 * Cloud calls carry the user's ID token (AI Logic authenticated-users mode). Wait for the anonymous
 * sign-in to finish first, so a call fired right after the app opens is not rejected with a 401.
 */
async function signedIn(mode: InferenceMode): Promise<void> {
  if (!usesCloud(mode) || !fb().auth || fb().auth.currentUser) return
  try {
    await ensureSignedIn()
  } catch {
    // offline or blocked: the call itself reports the error
  }
}

/**
 * Run one call. On invalid JSON, retry once, then throw a PipAIError with friendly copy.
 */
export function runCall<T>(
  stage: Stage,
  spec: ModelSpec,
  prompt: string | (string | Part)[],
  zod: ZodType<T>,
  opts: { trace?: boolean } = {},
): Promise<CallResult<T>> {
  return runModel(stage, spec, prompt, (res) => parse(res.text(), spec.mime, zod), opts)
}

/**
 * Streaming variant for one call: `onText` receives the reply as it grows. The final text is
 * validated like runCall. If streaming fails before any text arrives, it falls back to runCall,
 * so the result is never worse than a normal call.
 */
export async function runStream<T>(
  stage: Stage,
  spec: ModelSpec,
  prompt: string | (string | Part)[],
  zod: ZodType<T>,
  onText: (soFar: string) => void,
): Promise<CallResult<T>> {
  if (usesCloud(spec.mode) && !spec.ownQuota) return runCall(stage, spec, prompt, zod)
  await signedIn(spec.mode)
  const model = modelFor(spec)
  const t0 = performance.now()
  let text = ''
  try {
    // The timeout covers the whole stream: Nano can stall mid-reply too.
    const final = await withDeviceTimeout(
      spec.mode,
      (async () => {
        const res = await model.generateContentStream(prompt)
        for await (const chunk of res.stream) {
          text += chunk.text()
          onText(text)
        }
        return res.response
      })(),
    )
    const source = normalizeSource(final.inferenceSource, spec.mode)
    const data = parse(text || final.text(), spec.mime, zod)
    const ms = Math.round(performance.now() - t0)
    recordCall({ stage, source, ms, ok: true })
    track('pip_call', { source, stage, ms, streamed: true })
    return { data, source, ms }
  } catch (e) {
    console.warn('[pip] stream failed, using a normal call', String(e))
    return runCall(stage, spec, prompt, zod)
  }
}

/** Pull the last JSON object out of free text (tool calls cannot use a response schema). */
export function lastJson(text: string): unknown {
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]!)
  for (const c of fenced.reverse()) {
    try {
      return JSON.parse(c)
    } catch {
      // try the next one
    }
  }
  const end = text.lastIndexOf('}')
  for (let start = text.lastIndexOf('{', end); start >= 0; start = text.lastIndexOf('{', start - 1)) {
    try {
      return JSON.parse(text.slice(start, end + 1))
    } catch {
      // widen the window
    }
  }
  throw new SyntaxError('No JSON object in the reply')
}

/**
 * Generic runner: `read` turns the raw response into data (and throws if it is unusable,
 * which triggers one retry). Pacing, 429 waits, telemetry and traces are shared with runCall.
 */
export async function runModel<T>(
  stage: Stage,
  spec: ModelSpec,
  prompt: string | (string | Part)[],
  read: (res: EnhancedGenerateContentResponse) => T,
  opts: { trace?: boolean } = {},
): Promise<CallResult<T>> {
  const model = modelFor(spec)
  const attempt = async (): Promise<CallResult<T>> => {
    await signedIn(spec.mode)
    if (usesCloud(spec.mode) && !spec.ownQuota) await cloudSlot()
    const t0 = performance.now()
    let source: Source = 'UNKNOWN'
    try {
      const res = await withDeviceTimeout(spec.mode, model.generateContent(prompt))
      source = normalizeSource(res.response.inferenceSource, spec.mode)
      if (import.meta.env.DEV) rawLog.push({ stage, source, text: rawText(res.response).slice(0, 4000) })
      const data = read(res.response)
      const ms = Math.round(performance.now() - t0)
      recordCall({ stage, source, ms, ok: true })
      track('pip_call', { source, stage, ms })
      return { data, source, ms }
    } catch (e) {
      const ms = Math.round(performance.now() - t0)
      recordCall({ stage, source, ms, ok: false })
      track('pip_call_error', { stage, source })
      throw e
    }
  }
  // Rate limits (429) wait for the delay the server asks for, up to MAX_RATE_WAITS times.
  // Any other failure (bad JSON, schema mismatch) is retried once.
  const withRateWaits = async (): Promise<CallResult<T>> => {
    for (let waits = 0; ; waits++) {
      try {
        return await attempt()
      } catch (e) {
        const delay = rateLimitDelay(e)
        if (delay === null || waits >= MAX_RATE_WAITS) throw e
        setCooldown(delay)
        await sleep(delay)
      }
    }
  }
  const fail = (e: unknown): PipAIError => {
    const f = toFriendly(e)
    reportError(f, { stage, mode: spec.mode, model: spec.cloudModel, friendly: f.friendly })
    // App Check refused this browser: the SDK blocks it until the page reloads, so say so and keep the
    // message on screen with a Reload button (one at a time) instead of a toast that fades.
    if (/app.?check/i.test(String((e as Error)?.message ?? e)))
      toast.error('The security check did not pass in this tab. Reload the page to try again.', {
        id: 'app-check',
        duration: Infinity,
        action: { label: 'Reload', onClick: () => location.reload() },
      })
    return f
  }
  const run = async () => {
    if (spec.failFast) {
      try {
        return await attempt()
      } catch (e) {
        throw fail(e)
      }
    }
    try {
      return await withRateWaits()
    } catch (first) {
      if (isUnavailable(first)) throw fail(first)
      try {
        return await withRateWaits()
      } catch (second) {
        throw fail(second)
      }
    }
  }
  const traceName = TRACE_BY_STAGE[stage]
  return opts.trace !== false && traceName ? traced(traceName, run, { stage }) : run()
}

function rawText(r: EnhancedGenerateContentResponse): string {
  try {
    const calls = r.functionCalls()
    if (calls?.length) return JSON.stringify(calls)
    return r.text()
  } catch (e) {
    return `(no text: ${String(e)})`
  }
}

/**
 * On-device calls can hang without an error (seen in the kill test after ~50 minutes of calls).
 * A stuck call becomes a normal failure, so a vote or a probe moves on instead of freezing.
 * Cloud calls keep the SDK's own network timeouts.
 */
export function withDeviceTimeout<T>(mode: Mode, p: Promise<T>): Promise<T> {
  const onDevice = mode === InferenceMode.ONLY_ON_DEVICE || (mode === InferenceMode.PREFER_ON_DEVICE && nanoReady())
  if (!onDevice) return p
  const ms = rcNumber('device_timeout_ms')
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`on-device call timed out after ${Math.round(ms / 1000)}s`)), ms)
  })
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer))
}

/** SDK reports "on_device" / "in_cloud"; the UI and Analytics use ON_DEVICE / IN_CLOUD. */
export function normalizeSource(raw: string | undefined, mode: Mode): Source {
  const v = String(raw ?? '').toUpperCase()
  if (v === 'ON_DEVICE' || v === 'IN_CLOUD') return v
  if (mode === InferenceMode.ONLY_IN_CLOUD) return 'IN_CLOUD'
  if (mode === InferenceMode.ONLY_ON_DEVICE) return 'ON_DEVICE'
  return 'UNKNOWN'
}

const MAX_RATE_WAITS = 3

/** Calls that will (or may) use the cloud quota, so they go through pacing. */
function usesCloud(mode: Mode): boolean {
  if (mode === InferenceMode.ONLY_IN_CLOUD || mode === InferenceMode.PREFER_IN_CLOUD) return true
  // "Prefer on device" falls back to the cloud when Nano is not ready.
  return mode === InferenceMode.PREFER_ON_DEVICE && !nanoReady()
}

// Client-side pacing so one session stays under the project's per-minute cloud quota.
const sent: number[] = []
async function cloudSlot(): Promise<void> {
  const rpm = Math.max(1, rcNumber('cloud_rpm'))
  for (;;) {
    const now = Date.now()
    while (sent.length && now - sent[0]! > 60_000) sent.shift()
    const wait = Math.max(sent.length >= rpm ? 60_000 - (now - sent[0]!) + 50 : 0, cooldownLeft())
    if (wait <= 0) break
    await sleep(wait)
  }
  sent.push(Date.now())
}

function isUnavailable(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e).toLowerCase()
  return m.includes('not available') || /app.?check|recaptcha/.test(m) || m.includes('quota') || /429/.test(m)
}

export function toFriendly(e: unknown): PipAIError {
  const msg = String((e as Error)?.message ?? e)
  const m = msg.toLowerCase()
  let friendly = 'Pip got confused by that one. Please try again.'
  // App Check first: its errors mention throttling. Rate limits are matched precisely, because every
  // AI error message contains the URL ".../models/x:generateContent", which includes "rate".
  if (/app.?check|recaptcha/.test(m) || m.includes('permission')) friendly = 'This app could not verify itself. Reload the page and try again.'
  else if (/quota|\b429\b|rate.?limit|resource_exhausted/.test(m)) friendly = 'Pip needs a short break. Try again in a minute.'
  else if (/failed to fetch|networkerror|network request|offline|err_internet/.test(m) || (typeof navigator !== 'undefined' && navigator.onLine === false)) friendly = 'You look offline. Cloud steps need a connection.'
  else if (m.includes('not available')) friendly = 'The on-device model is not ready on this computer.'
  return new PipAIError(msg, friendly)
}

/** Run tasks with a small concurrency limit. Nano runs one prompt at a time anyway. */
export async function pool<I, O>(items: I[], limit: number, fn: (item: I, i: number) => Promise<O>): Promise<O[]> {
  const out: O[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i] as I, i)
    }
  })
  await Promise.all(workers)
  return out
}
