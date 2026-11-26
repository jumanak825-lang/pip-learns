// In-memory call log for the "Under the hood" drawer. Analytics gets the same events.
import { useSyncExternalStore } from 'react'

export type Source = 'ON_DEVICE' | 'IN_CLOUD' | 'UNKNOWN'
export type Stage =
  | 'build_exam'
  | 'probe'
  | 'pip_exam'
  | 'raise_hand'
  | 'hint'
  | 'tutor_tools'
  | 'verify_keys'
  | 'syllabus'
  | 'tts'
  | 'photo_notes'
  | 'pip_head'
  | 'moderation'
  | 'viva'
  | 'class_report'
  | 'pip_sketch'

export interface CallRecord {
  id: number
  stage: Stage
  source: Source
  ms: number
  ok: boolean
  at: number
}

let seq = 0
let calls: CallRecord[] = []
const listeners = new Set<() => void>()

export function recordCall(r: Omit<CallRecord, 'id' | 'at'>): void {
  calls = [...calls, { ...r, id: ++seq, at: Date.now() }].slice(-500)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useCalls(): CallRecord[] {
  return useSyncExternalStore(subscribe, () => calls)
}

export interface Summary {
  device: number
  cloud: number
  avoided: number
  avgDevice: number
  avgCloud: number
  byStage: Record<Stage, { device: number; cloud: number }>
}

export function summarize(list: CallRecord[]): Summary {
  const stages: Stage[] = ['build_exam', 'probe', 'pip_exam', 'raise_hand', 'hint', 'tutor_tools', 'verify_keys', 'syllabus', 'tts', 'class_report', 'photo_notes', 'pip_head', 'moderation', 'viva', 'pip_sketch']
  const byStage = Object.fromEntries(stages.map((s) => [s, { device: 0, cloud: 0 }])) as Summary['byStage']
  let dMs = 0
  let cMs = 0
  let device = 0
  let cloud = 0
  for (const c of list) {
    if (!c.ok) continue
    if (c.source === 'ON_DEVICE') {
      device++
      dMs += c.ms
      byStage[c.stage].device++
    } else if (c.source === 'IN_CLOUD') {
      cloud++
      cMs += c.ms
      byStage[c.stage].cloud++
    }
  }
  return {
    device,
    cloud,
    // every on-device call is a cloud call we did not pay for
    avoided: device,
    avgDevice: device ? Math.round(dMs / device) : 0,
    avgCloud: cloud ? Math.round(cMs / cloud) : 0,
    byStage,
  }
}
