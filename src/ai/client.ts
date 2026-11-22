// Shared runner for every Pip AI call.
// One model instance per job. Every call: validates JSON with zod (retry once), reads
// inferenceSource, logs the Analytics `pip_call` event, wraps in a Performance trace.
import {
  getGenerativeModel,
  InferenceMode,
  type GenerativeModel,
  type Part,
  type Schema,
} from 'firebase/ai'
import type { ZodType } from 'zod'
import { fb, track, traced } from '../firebase'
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
  schema: Schema
  /** "application/json" or "text/x.enum" */
  mime: 'application/json' | 'text/x.enum'
  thinkingBudget?: number
  temperature?: number
}

const cache = new Map<string, GenerativeModel>()

/** Dev only: raw model replies, read by automated tests through window.__pip.rawLog. */
export const rawLog: { stage: Stage; source: Source; text: string }[] = []

export function modelFor(spec: ModelSpec): GenerativeModel {
  const cacheKey = JSON.stringify([spec.key, spec.mode, spec.cloudModel, spec.system ?? '', spec.thinkingBudget ?? 0])
  const hit = cache.get(cacheKey)
  if (hit) return hit
  const model = getGenerativeModel(fb().ai, {
    mode: spec.mode,
    inCloudParams: {
      model: spec.cloudModel,
      ...(spec.system ? { systemInstruction: spec.system } : {}),
      generationConfig: {
        responseMimeType: spec.mime,
        responseSchema: spec.schema,
        ...(spec.temperature !== undefined ? { temperature: spec.temperature } : {}),
        ...(spec.thinkingBudget !== undefined ? { thinkingConfig: { thinkingBudget: spec.thinkingBudget } } : {}),
      },
    },
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
        ...(spec.system
          ? { initialPrompts: [{ role: 'system', content: [{ type: 'text', value: spec.system }] }] }
          : {}),
      },
      promptOptions: { responseConstraint: spec.schema },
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
}

function parse<T>(text: string, mime: ModelSpec['mime'], zod: ZodType<T>): T {
  let value: unknown = text.trim()
  if (mime === 'application/json') {
    const s = String(value).replace(/^```(?:json)?\s*|\s*```$/g, '')
    value = JSON.parse(s)
  } else {
    value = String(value).replace(/^"|"$/g, '')
  }
  return zod.parse(value)
}

/**
 * Run one call. On invalid JSON, retry once, then throw a PipAIError with friendly copy.
 */
export async function runCall<T>(
  stage: Stage,
  spec: ModelSpec,
  prompt: string | (string | Part)[],
  zod: ZodType<T>,
  opts: { trace?: boolean } = {},
): Promise<CallResult<T>> {
  const model = modelFor(spec)
  const attempt = async (): Promise<CallResult<T>> => {
    if (usesCloud(spec.mode)) await cloudSlot()
    const t0 = performance.now()
    let source: Source = 'UNKNOWN'
    try {
      const res = await model.generateContent(prompt)
      source = normalizeSource(res.response.inferenceSource, spec.mode)
      const text = res.response.text()
      if (import.meta.env.DEV) rawLog.push({ stage, source, text: text.slice(0, 4000) })
      const data = parse(text, spec.mime, zod)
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
  const run = async () => {
    try {
      return await withRateWaits()
    } catch (first) {
      if (isUnavailable(first)) throw toFriendly(first)
      try {
        return await withRateWaits()
      } catch (second) {
        throw toFriendly(second)
      }
    }
  }
  const traceName = TRACE_BY_STAGE[stage]
  return opts.trace !== false && traceName ? traced(traceName, run, { stage }) : run()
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
  return m.includes('on-device model is not available') || m.includes('not available') || m.includes('app check') || m.includes('quota') || m.includes('429')
}

function toFriendly(e: unknown): PipAIError {
  const msg = String((e as Error)?.message ?? e)
  const m = msg.toLowerCase()
  let friendly = 'Pip got confused by that one. Please try again.'
  if (m.includes('quota') || m.includes('429') || m.includes('rate')) friendly = 'Pip needs a short break. Try again in a minute.'
  else if (m.includes('app check') || m.includes('permission')) friendly = 'This app could not verify itself. Reload the page and try again.'
  else if (m.includes('network') || m.includes('fetch') || m.includes('offline')) friendly = 'You look offline. Cloud steps need a connection.'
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
