// Pip raises a hand: PREFER_ON_DEVICE. Runs while typing (debounced). Not scored, so fallback is fine.
import { InferenceMode, runCall, type CallResult } from './client'
import { persona, raiseHandPrompt, raiseHandSchema, raiseHandZod } from './prompts'
import { rcString } from '../config/remote'

export async function raiseHand(
  topic: string,
  lesson: string,
): Promise<CallResult<{ confused: boolean; question: string }>> {
  return runCall(
    'raise_hand',
    {
      key: 'raise_hand',
      mode: InferenceMode.PREFER_ON_DEVICE,
      cloudModel: rcString('cloud_model_standin'),
      system: persona(),
      schema: raiseHandSchema,
      mime: 'application/json',
    },
    raiseHandPrompt(topic, lesson),
    raiseHandZod,
  )
}
