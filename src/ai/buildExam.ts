// Build exam: ONLY_IN_CLOUD. A strong model writes questions and tags misconceptions.
import { InferenceMode, runCall } from './client'
import { buildExamPrompt, buildExamPromptHard, examSchema, examZod } from './prompts'
import { rcNumber, rcString } from '../config/remote'
import { balanceAnswers, type Question } from './scoring'

export type ExamStyle = 'standard' | 'hard'

export async function buildExam(
  topic: string,
  count = rcNumber('questions_to_build'),
  style: ExamStyle = rcString('exam_style') === 'hard' ? 'hard' : 'standard',
): Promise<Question[]> {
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
    style === 'hard' ? buildExamPromptHard(topic, count) : buildExamPrompt(topic, count),
    examZod,
  )
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)
  // Drop repeated stems, then spread the right answers evenly over A to D.
  const seen = new Set<string>()
  const unique = data.questions.filter((q) => {
    const k = q.stem.trim().toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  const cleaned = unique.map((q) => ({
    stem: q.stem.trim(),
    options: q.options.map((o) => o.trim()) as Question['options'],
    correct: q.correct,
    tags: q.tags.map((t, j) => (j === q.correct ? '' : kebab(t) || 'other')) as Question['tags'],
  }))
  return balanceAnswers(cleaned).map((q, i) => ({ id: `${slug}-${i + 1}`, ...q }))
}

function kebab(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
}
