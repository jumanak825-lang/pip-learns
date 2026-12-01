// Pip speaks. Gemini TTS (cloud, Remote Config `cloud_model_tts`) gives Pip its own voice.
// Offline, when the TTS quota runs out, or if the call fails, Pip falls back to the browser voice
// (speechSynthesis, on-device). Feature flag: `pip_speaks`; the learner can mute it.
// Latest wins: a new line stops the one playing, so Pip never lags behind the exam.
import { useSyncExternalStore } from 'react'
import { InferenceMode, runModel } from '../ai/client'
import { ttsPrompt } from '../ai/prompts'
import { rcString } from '../config/remote'

const KEY = 'pip.voice.on'
const listeners = new Set<() => void>()
let on = read()

function read(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}

export const canSpeak = () =>
  typeof window !== 'undefined' && ('speechSynthesis' in window || 'AudioContext' in window)

export function setVoiceOn(v: boolean): void {
  on = v
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    // optional preference
  }
  if (!v) hush()
  listeners.forEach((l) => l())
}

export function useVoiceOn(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => on,
  )
}

// ---------- Gemini TTS ----------

/** After a failure (quota, offline), use the browser voice for a while. */
const OFF_KEY = 'pip.voice.geminiOffUntil'
const GEMINI_BACKOFF_MS = 5 * 60_000
/** The free TTS quota is daily: once it is used up, do not ask again for hours (each ask is a 429 in the console). */
const QUOTA_BACKOFF_MS = 6 * 60 * 60_000
let geminiOffUntil = readOffUntil()

function readOffUntil(): number {
  try {
    return Number(localStorage.getItem(OFF_KEY)) || 0
  } catch {
    return 0
  }
}

function pauseGemini(err: unknown): void {
  const quota = /429|quota|RESOURCE_EXHAUSTED/i.test(String(err))
  geminiOffUntil = Date.now() + (quota ? QUOTA_BACKOFF_MS : GEMINI_BACKOFF_MS)
  if (!quota) return
  try {
    localStorage.setItem(OFF_KEY, String(geminiOffUntil))
  } catch {
    // remembered for this session only
  }
}
/** Same line, same audio: "You did not teach me this." is only fetched once. */
const clips = new Map<string, Promise<Float32Array>>()
let ctx: AudioContext | null = null
let playing: AudioBufferSourceNode | null = null
let turn = 0

/** Decode 16-bit little-endian PCM (what Gemini TTS returns) to floats. */
export function pcm16ToFloat(b64: string): Float32Array {
  const bin = atob(b64)
  const out = new Float32Array(bin.length >> 1)
  for (let i = 0; i < out.length; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)
    if (v >= 0x8000) v -= 0x10000
    out[i] = v / 0x8000
  }
  return out
}

function geminiClip(text: string): Promise<Float32Array> {
  const hit = clips.get(text)
  if (hit) return hit
  const p = runModel(
    'tts',
    {
      key: 'tts',
      mode: InferenceMode.ONLY_IN_CLOUD,
      cloudModel: rcString('cloud_model_tts'),
      mime: 'text/plain',
      ownQuota: true,
      // Quota out or offline: fall back to the browser voice at once instead of waiting.
      failFast: true,
      generation: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: rcString('tts_voice') || 'Puck' } } },
      },
    },
    ttsPrompt(text),
    (res) => {
      const part = res.candidates?.[0]?.content?.parts?.find((x) => 'inlineData' in x && x.inlineData)
      const data = part && 'inlineData' in part ? part.inlineData?.data : undefined
      if (!data) throw new SyntaxError('No audio in the reply')
      return pcm16ToFloat(data)
    },
  ).then((r) => r.data)
  clips.set(text, p)
  p.catch(() => clips.delete(text))
  return p
}

function playPcm(samples: Float32Array): void {
  ctx ??= new AudioContext()
  void ctx.resume()
  const buf = ctx.createBuffer(1, samples.length, 24_000)
  buf.getChannelData(0).set(samples)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.connect(ctx.destination)
  stopAudio()
  playing = src
  src.onended = () => {
    if (playing === src) playing = null
  }
  src.start()
}

function stopAudio(): void {
  try {
    playing?.stop()
  } catch {
    // already stopped
  }
  playing = null
}

// ---------- Browser voice (on-device fallback) ----------

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  return voices.find((v) => /female|samantha|zira|aria|jenny/i.test(v.name)) ?? voices[0] ?? null
}

function browserSay(text: string): void {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(text)
  const v = pickVoice()
  if (v) u.voice = v
  u.rate = 1.05
  u.pitch = 1.35
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

export type VoiceSource = 'gemini' | 'browser'
let lastVoice: VoiceSource | null = null
export const lastVoiceSource = () => lastVoice

/** Speak a line. Returns which voice was used (or will be tried first). */
export function say(text: string): VoiceSource | null {
  if (!on || !canSpeak() || !text.trim()) return null
  const my = ++turn
  const useGemini = !!rcString('cloud_model_tts') && navigator.onLine && Date.now() > geminiOffUntil
  if (!useGemini) {
    lastVoice = 'browser'
    browserSay(text)
    return 'browser'
  }
  // Short wait first: during a burst of answers only the newest line is fetched (saves TTS quota).
  setTimeout(() => {
    if (my === turn && on) speakGemini(text, my)
  }, 300)
  return 'gemini'
}

function speakGemini(text: string, my: number): void {
  geminiClip(text.trim()).then(
    (samples) => {
      if (my !== turn || !on) return // a newer line arrived first
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      lastVoice = 'gemini'
      playPcm(samples)
    },
    (err) => {
      console.warn('[pip] Gemini voice unavailable, using the browser voice', String(err))
      pauseGemini(err)
      if (my === turn && on) {
        lastVoice = 'browser'
        browserSay(text)
      }
    },
  )
}

export function hush(): void {
  turn++
  stopAudio()
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}

/**
 * The Professor (viva) speaks with the browser voice: a lower, slower voice that is clearly not Pip,
 * and it keeps Gemini TTS's small daily quota for Pip. Resolves when the line has been spoken.
 */
export function professorSay(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!on || typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return resolve()
    hush()
    const u = new SpeechSynthesisUtterance(text)
    const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
    const v = voices.find((x) => /male|david|mark|guy|daniel|george/i.test(x.name) && !/female/i.test(x.name)) ?? voices[0]
    if (v) u.voice = v
    u.rate = 0.95
    u.pitch = 0.8
    u.onend = () => resolve()
    u.onerror = () => resolve()
    window.speechSynthesis.speak(u)
    // Some voices never fire onend; do not leave the viva waiting.
    setTimeout(resolve, Math.min(20_000, 1500 + text.length * 90))
  })
}
