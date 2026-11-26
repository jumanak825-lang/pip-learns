// Inside Pip's head: PREFER_ON_DEVICE. Pip lists what it now believes from the lesson, each belief
// linked to the sentence that taught it. Runs on Nano for free when available. Flag `pip_head`.
import { InferenceMode, runCall, type CallResult } from './client'
import { MAX_BELIEFS, persona, pipHeadPrompt, pipHeadSchema, pipHeadZod } from './prompts'
import { numberedSentences, splitSentences } from '../lib/sentences'
import { rcString } from '../config/remote'

export interface Belief {
  belief: string
  /** 0-based sentence index, or -1 if the model pointed nowhere valid */
  sentence: number
}

export async function pipHead(topic: string, lesson: string): Promise<CallResult<Belief[]>> {
  const count = splitSentences(lesson).length
  const r = await runCall(
    'pip_head',
    {
      key: 'pip_head',
      mode: InferenceMode.PREFER_ON_DEVICE,
      cloudModel: rcString('cloud_model_standin'),
      system: persona(),
      schema: pipHeadSchema,
      mime: 'application/json',
      temperature: 0.3,
    },
    pipHeadPrompt(topic, numberedSentences(lesson)),
    pipHeadZod,
  )
  const seen = new Set<string>()
  const beliefs = r.data.beliefs
    .map((b) => ({ belief: b.belief.trim(), sentence: b.sentence >= 1 && b.sentence <= count ? b.sentence - 1 : -1 }))
    .filter((b) => {
      const k = b.belief.toLowerCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
    .slice(0, MAX_BELIEFS)
  return { ...r, data: beliefs }
}
