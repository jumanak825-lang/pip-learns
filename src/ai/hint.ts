// Tutor hint: PREFER_IN_CLOUD. Quality first; offline falls back to Nano for a simpler hint.
// Remote Config `hint_style` ("socratic" or "worked_example") is the A/B Testing parameter.
import { InferenceMode, runCall, type CallResult } from './client'
import { formatQuestion, hintPrompt, hintSchema, hintZod, type HintStyle } from './prompts'
import { CHOICES, humanTag, type MisconceptionGroup } from './scoring'
import { rcNumber, rcString } from '../config/remote'

export function hintStyle(): HintStyle {
  return rcString('hint_style') === 'worked_example' ? 'worked_example' : 'socratic'
}

/** The wrong answers as text, grouped by misconception. Shared by the hint and the tutor tools. */
export function formatMistakes(groups: MisconceptionGroup[]): string {
  return groups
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
}

export async function hint(
  topic: string,
  lesson: string,
  groups: MisconceptionGroup[],
): Promise<CallResult<{ gap: string; question: string }>> {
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
    hintPrompt(topic, lesson, formatMistakes(groups), hintStyle()),
    hintZod,
  )
}
