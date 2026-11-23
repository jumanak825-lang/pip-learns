// Tutor tools: ONLY_IN_CLOUD with function calling (on-device has no function calling).
// The tutor calls highlightSentence() to mark the lesson line behind a wrong answer, and
// addPractice() to give the LEARNER one practice question on the idea the lesson missed.
// The app executes both calls in the UI. Feature flag: `tutor_tools`.
import { FunctionCallingMode, Schema, type FunctionCall } from 'firebase/ai'
import { z } from 'zod'
import { InferenceMode, runModel, type CallResult } from './client'
import { formatMistakes } from './hint'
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

const MAX_HIGHLIGHTS = 3

const TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'highlightSentence',
        description:
          'Mark one numbered sentence of the lesson that caused a wrong answer, because it is false, misleading or too vague. Call once per sentence.',
        parameters: Schema.object({
          properties: {
            sentence: Schema.integer({ description: 'The sentence number from the numbered lesson.' }),
            why: Schema.string({
              description:
                'Under 15 words. A question to the learner that points at the problem in this sentence, for example "Does weight alone decide if something sinks?" Never state the correct fact.',
            }),
          },
        }),
      },
      {
        name: 'addPractice',
        description:
          'Add one short multiple choice practice question for the learner on the idea the lesson got wrong or left out.',
        parameters: Schema.object({
          properties: {
            stem: Schema.string({ description: 'Under 25 words. Not a copy of an exam question.' }),
            options: Schema.array({ items: Schema.string(), description: 'Exactly 4 short options.' }),
            correct: Schema.integer({ description: 'Index 0 to 3 of the correct option.' }),
            explain: Schema.string({ description: 'One sentence explaining why the correct option is right.' }),
          },
        }),
      },
    ],
  },
]

const highlightZod = z.object({ sentence: z.number().int(), why: z.string().min(2) })
const practiceZod = z.object({
  stem: z.string().min(3),
  options: z.array(z.string().min(1)).length(4),
  correct: z.number().int().min(0).max(3),
  explain: z.string().min(3),
})

function prompt(topic: string, lesson: string, mistakes: string): string {
  return `A learner taught a small AI student about "${topic}". The student only knows the lesson, so its
wrong answers point to sentences in the lesson that are false, misleading or too vague.

LESSON (numbered sentences):
${numberedSentences(lesson)}

WRONG ANSWERS (grouped by misconception):
${mistakes}

Do both:
1. Call highlightSentence for each sentence (at most ${MAX_HIGHLIGHTS}) that caused a wrong answer.
   If the problem is something the lesson never says, do not highlight anything for it.
2. Call addPractice exactly once, on the idea the lesson most needs to fix.
The learner must still work out the fix. In "why", ask a pointed question; never state the correct fact.
Plain English. No em dashes.`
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
      tools: TOOLS,
      // ANY: the model must answer with function calls, which the app then runs.
      toolConfig: { functionCallingConfig: { mode: FunctionCallingMode.ANY } },
    },
    prompt(topic, lesson, formatMistakes(groups)),
    (res) => readMarks(res.functionCalls(), count),
  )
}
