// Tutor hint: PREFER_IN_CLOUD. Quality first; offline falls back to Nano for a simpler hint.
import { InferenceMode, runCall, type CallResult } from './client'
import { formatQuestion, hintPrompt, hintSchema, hintZod } from './prompts'
import { CHOICES, humanTag, type MisconceptionGroup } from './scoring'
import { rcNumber, rcString } from '../config/remote'

export async function hint(
  topic: string,
  lesson: string,
  groups: MisconceptionGroup[],
): Promise<CallResult<{ gap: string; question: string }>> {
  const mistakes = groups
    .map(
      (g) =>
        `[${humanTag(g.tag)}]\n` +
        g.questions
          .map(
            ({ q, a }) =>
              `${formatQuestion(q)}\nStudent answered ${a.answer} ("${a.reason}"). Correct: ${CHOICES[q.correct]}.`,
          )
          .join('\n'),
    )
    .join('\n\n')
  return runCall(
    'hint',
    {
      key: 'hint',
      mode: InferenceMode.PREFER_IN_CLOUD,
      cloudModel: rcString('cloud_model_hint'),
      schema: hintSchema,
      mime: 'application/json',
      thinkingBudget: rcNumber('thinking_budget_hint'),
    },
    hintPrompt(topic, lesson, mistakes),
    hintZod,
  )
}
