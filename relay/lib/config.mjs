// Model names come from Remote Config (server template), never hard-coded in logic.
import { getRemoteConfig } from 'firebase-admin/remote-config'
import { admin } from './admin.mjs'

const DEFAULTS = { cloud_model_report: 'gemini-3.5-flash-lite', cloud_model_exam: 'gemini-3.5-flash-lite' }
let cached = null
let at = 0

export async function rc(key) {
  if (!cached || Date.now() - at > 10 * 60_000) {
    try {
      const t = getRemoteConfig(admin()).initServerTemplate({ defaultConfig: DEFAULTS })
      await t.load()
      cached = t.evaluate()
    } catch {
      cached = null
    }
    at = Date.now()
  }
  try {
    return cached?.getString(key) || DEFAULTS[key] || ''
  } catch {
    return DEFAULTS[key] || ''
  }
}
