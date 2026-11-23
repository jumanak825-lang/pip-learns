// Pip speaks: reads Pip's answers aloud with the browser voice (works offline, on-device).
// Gemini TTS is not available through Firebase AI Logic generateContent on web, so the browser
// voice is the path. Feature flag: `pip_speaks`; the learner can mute it.
import { useSyncExternalStore } from 'react'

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

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

export function setVoiceOn(v: boolean): void {
  on = v
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    // optional preference
  }
  if (!v && canSpeak()) window.speechSynthesis.cancel()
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

/** A young, bright voice if the browser has one; otherwise the default English voice. */
function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'))
  return voices.find((v) => /female|samantha|zira|aria|jenny/i.test(v.name)) ?? voices[0] ?? null
}

export function say(text: string): void {
  if (!on || !canSpeak() || !text.trim()) return
  const u = new SpeechSynthesisUtterance(text)
  const v = pickVoice()
  if (v) u.voice = v
  u.rate = 1.05
  u.pitch = 1.35
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

export function hush(): void {
  if (canSpeak()) window.speechSynthesis.cancel()
}
