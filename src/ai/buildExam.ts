// Build exam: ONLY_IN_CLOUD. A strong model writes questions and tags misconceptions.
import { InferenceMode, runCall } from './client'
import { buildExamPrompt, examSchema, examZod } from './prompts'
import { rcNumber, rcString } from '../config/remote'
import type { Question } from './scoring'

export async function buildExam(topic: string, count = rcNumber('questions_to_build')): Promise<Question[]> {
  const { data } = await runCall(
    'build_exam',
    {
      key: 'build_exam',
      mode: InferenceMode.ONLY_IN_CLOUD,
      cloudModel: rcString('cloud_model_exam'),
      schema: examSchema,
      mime: 'application/json',
      thinkingBudget: rcNumber('thinking_budget_exam'),
    },
    buildExamPrompt(topic, count),
    examZod,
  )
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)
  return data.questions.map((q, i) => ({
    id: `${slug}-${i + 1}`,
    stem: q.stem,
    options: q.options as Question['options'],
    correct: q.correct,
    tags: q.tags.map((t, j) => (j === q.correct ? '' : t || 'other')) as Question['tags'],
  }))
}
