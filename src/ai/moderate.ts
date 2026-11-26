// Hall of lessons moderation: ONLY_IN_CLOUD. A lesson is checked before it is shared publicly:
// on topic, no personal information, nothing harmful. Without Cloud Functions this check runs in
// the client; the Firestore rules still require the fields and a passing score.
import { InferenceMode, runCall } from './client'
import { moderationPrompt, moderationSchema, moderationZod } from './prompts'
import { rcString } from '../config/remote'

/** Cheap local checks first, so obvious personal info never even reaches the model. */
export function localPiiCheck(lesson: string): string | null {
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(lesson)) return 'Please remove the email address before sharing.'
  if (/(\+?\d[\d\s().-]{8,}\d)/.test(lesson)) return 'Please remove the phone number before sharing.'
  if (/https?:\/\/|www\./i.test(lesson)) return 'Please remove links before sharing.'
  if (/(^|\s)@[a-z0-9_]{3,}/i.test(lesson)) return 'Please remove social media handles before sharing.'
  return null
}

export async function moderateLesson(topic: string, lesson: string): Promise<{ ok: boolean; reason: string }> {
  const local = localPiiCheck(lesson)
  if (local) return { ok: false, reason: local }
  const r = await runCall(
    'moderation',
    {
      key: 'moderation',
      mode: InferenceMode.ONLY_IN_CLOUD,
      cloudModel: rcString('cloud_model_hint'),
      schema: moderationSchema,
      mime: 'application/json',
      temperature: 0,
    },
    moderationPrompt(topic, lesson),
    moderationZod,
  )
  return { ok: r.data.ok, reason: r.data.reason.trim() || (r.data.ok ? '' : 'This lesson cannot be shared as it is.') }
}
