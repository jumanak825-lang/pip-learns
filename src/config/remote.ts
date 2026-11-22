import { getValue } from 'firebase/remote-config'
import { fb, isConfigured } from '../firebase'
import { REMOTE_DEFAULTS } from './remoteDefaults'

function raw(key: string) {
  if (!isConfigured) return null
  try {
    return getValue(fb().rc, key)
  } catch {
    return null
  }
}

export function rcString(key: string): string {
  const v = raw(key)
  const s = v?.asString()
  return s && s.length > 0 ? s : String(REMOTE_DEFAULTS[key] ?? '')
}

export function rcNumber(key: string): number {
  const v = raw(key)
  const n = v ? v.asNumber() : Number.NaN
  return Number.isFinite(n) && n > 0 ? n : Number(REMOTE_DEFAULTS[key] ?? 0)
}

export function rcBool(key: string): boolean {
  const v = raw(key)
  if (v && v.getSource() !== 'static') return v.asBoolean()
  return Boolean(REMOTE_DEFAULTS[key])
}
