// The Professor's viva: ONLY_IN_CLOUD. Gemini writes spoken questions from the learner's lesson and
// judges each spoken answer. Flag `viva`.
import { InferenceMode, runCall } from './client'
import { VIVA_QUESTIONS, vivaJudgePrompt, vivaJudgeSchema, vivaJudgeZod, vivaQuestionsPrompt, vivaQuestionsSchema, vivaQuestionsZod } from './prompts'
import { rcNumber, rcString } from '../config/remote'

const spec = (key: string, schema: typeof vivaQuestionsSchema) => ({
  key,
  mode: InferenceMode.ONLY_IN_CLOUD,
  cloudModel: rcString('cloud_model_hint'),
  schema,
  mime: 'application/json' as const,
  thinkingBudget: rcNumber('thinking_budget_hint'),
})

export async function vivaQuestions(topic: string, lesson: string): Promise<string[]> {
  const r = await runCall('viva', spec('viva_questions', vivaQuestionsSchema), vivaQuestionsPrompt(topic, lesson), vivaQuestionsZod)
  return r.data.questions.map((q) => q.trim()).filter(Boolean).slice(0, VIVA_QUESTIONS)
}

export type Verdict = 'solid' | 'partly' | 'missing'

export async function vivaJudge(topic: string, question: string, answer: string, lesson = ''): Promise<{ verdict: Verdict; feedback: string }> {
  const r = await runCall('viva', spec('viva_judge', vivaJudgeSchema), vivaJudgePrompt(topic, question, answer, lesson), vivaJudgeZod)
  return { verdict: r.data.verdict, feedback: r.data.feedback.trim() }
}

/** Viva passed: at least two solid answers, and none missing. */
export function vivaPassed(verdicts: Verdict[]): boolean {
  return verdicts.filter((v) => v === 'solid').length >= 2 && !verdicts.includes('missing')
}
