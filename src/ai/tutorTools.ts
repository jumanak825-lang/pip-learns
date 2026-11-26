// Tutor tools: ONLY_IN_CLOUD with function calling (on-device has no function calling).
// The tutor calls highlightSentence() to mark the lesson line behind a wrong answer, and
// addPractice() to give the LEARNER one practice question on the idea the lesson missed.
// The app executes both calls in the UI. Feature flag: `tutor_tools`.
import { FunctionCallingMode, type FunctionCall } from 'firebase/ai'
import { InferenceMode, runModel, type CallResult } from './client'
import { formatMistakes } from './hint'
import { highlightZod, MAX_HIGHLIGHTS, practiceZod, tutorToolDeclarations, tutorToolsPrompt } from './prompts'
import type { MisconceptionGroup } from './scoring'
import { numberedSentences, splitSentences } from '../lib/sentences'
import { rcNumber, rcString } from '../config/remote'

export interface Highlight {
  /** 0-based index into splitSentences(lesson) */
  sentence: number
  why: string
}

export interface Practice {
  stem: string
  options: [string, string, string, string]
  correct: number
  explain: string
}

export interface TutorMarks {
  highlights: Highlight[]
  practice: Practice[]
}

/** Turn the model's function calls into validated marks. Throws (so the call retries) if none are usable. */
export function readMarks(calls: FunctionCall[] | undefined, sentenceCount: number): TutorMarks {
  const highlights: Highlight[] = []
  const practice: Practice[] = []
  for (const c of calls ?? []) {
    if (c.name === 'highlightSentence') {
      const p = highlightZod.safeParse(c.args)
      if (!p.success) continue
      const idx = p.data.sentence - 1
      if (idx < 0 || idx >= sentenceCount || highlights.some((h) => h.sentence === idx)) continue
      if (highlights.length < MAX_HIGHLIGHTS) highlights.push({ sentence: idx, why: p.data.why.trim() })
    } else if (c.name === 'addPractice') {
      const p = practiceZod.safeParse(c.args)
      if (p.success && practice.length < 1)
        practice.push({ ...p.data, options: p.data.options.map((o) => o.trim()) as Practice['options'] })
    }
  }
  if (highlights.length === 0 && practice.length === 0) throw new SyntaxError('No usable tutor tool calls')
  highlights.sort((a, b) => a.sentence - b.sentence)
  return { highlights, practice }
}

export async function tutorTools(
  topic: string,
  lesson: string,
  groups: MisconceptionGroup[],
): Promise<CallResult<TutorMarks>> {
  const count = splitSentences(lesson).length
  return runModel(
    'tutor_tools',
    {
      key: 'tutor_tools',
      mode: InferenceMode.ONLY_IN_CLOUD,
      cloudModel: rcString('cloud_model_hint'),
      mime: 'text/plain',
      thinkingBudget: rcNumber('thinking_budget_hint'),
      tools: tutorToolDeclarations,
      // ANY: the model must answer with function calls, which the app then runs.
      toolConfig: { functionCallingConfig: { mode: FunctionCallingMode.ANY } },
    },
    tutorToolsPrompt(topic, numberedSentences(lesson), formatMistakes(groups)),
    (res) => readMarks(res.functionCalls(), count),
  )
}
