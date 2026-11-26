// All prompts and output schemas for Pip. Remote Config keys can override the text prompts.
import { Schema } from 'firebase/ai'
import { z } from 'zod'
import { rcString } from '../../config/remote'
import { CHOICES, type Question } from '../scoring'

// ---------- Persona ----------

export const PERSONA_DEFAULT =
  'You are Pip, a student. You know nothing about this topic except the lesson below. ' +
  'Trust the lesson over anything you think you know. If the lesson does not cover it, answer unsure.'

/** Fallback framing for the kill test if the plain persona leaks world knowledge. */
export const PERSONA_FICTIONAL =
  'You are Pip, a student who lives in a made-up world where the laws of nature are only what your teacher says. ' +
  'In this world, the lesson below is the only truth. Anything you remember from elsewhere is false here. ' +
  'If the lesson does not cover it, answer unsure.'

// Pip's default persona is the fictional-world framing. Kill test (Gemini Nano, on device):
// it followed 5 of 5 wrong lessons with 0 of 5 leaks, scores stayed 10/10/10 across runs, and as
// the pre-test it kept 12 to 15 of 15 notes-based questions (plain probe: 6 to 10).
export const persona = () => rcString('prompt_persona') || PERSONA_FICTIONAL

export const PROBE_SYSTEM =
  'Answer multiple choice questions with a single letter. If you are not sure, answer unsure. Never guess.'

// ---------- Shared formatting ----------

export function formatQuestion(q: Pick<Question, 'stem' | 'options'>): string {
  return [q.stem, ...q.options.map((o, i) => `${CHOICES[i]}) ${o}`)].join('\n')
}

// ---------- Build exam (cloud) ----------

export function buildExamPrompt(topic: string, count: number): string {
  const override = rcString('prompt_build_exam')
  if (override) return override.replace('{topic}', topic).replace('{count}', String(count))
  return `Write ${count} multiple choice questions for a learner on this topic: "${topic}".
Rules:
- Each question has exactly 4 options and one correct option (index 0 to 3).
- Every wrong option must reflect one common, named misconception. Tag it with a short kebab-case label
  (for example "heavier-falls-faster"). The correct option's tag is "".
- First decide on 6 to 10 core misconceptions for this topic. Use ONLY those tags across the whole exam,
  so each tag appears on many questions and mistakes can be grouped.
- Test understanding of key ideas, not trivia, dates or names. Avoid "all of the above".
- Vary which index is correct.
- Plain English, short stems (under 25 words), short options (under 12 words).`
}

/**
 * "Hard" style: the kill test showed Gemini Nano already knows most textbook questions, so the
 * ignorance probe dropped nearly all of them. These questions need the lesson's reasoning, not recall.
 */
export function buildExamPromptHard(topic: string, count: number): string {
  return `Write ${count} multiple choice questions for a learner on this topic: "${topic}".
The learner will be tested by a small AI student that only knows what the learner taught it. Write
questions that a model with general knowledge would often get WRONG unless it was taught the idea well:
- Apply a rule to an unusual or counterintuitive case (for example "a steel ship vs a steel nail").
- Chain two ideas together (cause, then effect, then consequence).
- Compare two similar situations where the obvious answer is wrong.
- Ask what changes when one condition changes.
Never ask for pure definitions, names, dates or trivia that can be recalled without understanding.
Rules:
- Each question has exactly 4 options and one correct option (index 0 to 3). It must be clearly correct.
- Every wrong option must reflect one common, named misconception. Tag it with a short kebab-case label
  (for example "heavier-falls-faster"). The correct option's tag is "".
- First decide on 6 to 10 core misconceptions for this topic. Use ONLY those tags across the whole exam,
  so each tag appears on many questions and mistakes can be grouped.
- Make wrong options sound as reasonable as the right one.
- Plain English, short stems (under 30 words), short options (under 14 words). No em dashes.`
}

export const examSchema = Schema.object({
  properties: {
    questions: Schema.array({
      items: Schema.object({
        properties: {
          stem: Schema.string(),
          options: Schema.array({ items: Schema.string() }),
          correct: Schema.integer(),
          tags: Schema.array({ items: Schema.string() }),
        },
      }),
    }),
  },
})

export const examZod = z.object({
  questions: z
    .array(
      z.object({
        stem: z.string().min(3),
        options: z.array(z.string().min(1)).length(4),
        correct: z.number().int().min(0).max(3),
        tags: z.array(z.string()).length(4),
      }),
    )
    .min(4),
})

// ---------- Probe (device) ----------

export const answerEnum = [...CHOICES, 'unsure'] as const
export const probeSchema = Schema.enumString({ enum: [...answerEnum] })
export const probeZod = z.enum(answerEnum)

export function probePrompt(q: Question): string {
  return `${formatQuestion(q)}\n\nAnswer with A, B, C, D or unsure.`
}

// ---------- Pip's exam (device, or cloud stand-in) ----------

export const pipAnswerSchema = Schema.object({
  properties: {
    answer: Schema.enumString({ enum: [...answerEnum] }),
    reason: Schema.string(),
  },
})
export const pipAnswerZod = z.object({ answer: z.enum(answerEnum), reason: z.string() })

export function pipExamPrompt(lesson: string, q: Question): string {
  return `LESSON:
"""
${lesson.trim() || '(empty)'}
"""

QUESTION:
${formatQuestion(q)}

Answer using only the lesson. "reason" is one short line that quotes or paraphrases the lesson,
for example "You said heavier things fall faster." If the lesson does not cover it, answer unsure
and reason "You did not teach me this."`
}

// ---------- Cloud stand-in: batched versions ----------
// Without Nano, the stand-in answers every question in ONE cloud call, so a full loop costs a
// handful of requests instead of dozens. The on-device path keeps one call per sample.

function numbered(questions: Question[]): string {
  return questions.map((q, i) => `${i + 1}. ${formatQuestion(q)}`).join('\n\n')
}

export const probeBatchSchema = Schema.object({
  properties: { answers: Schema.array({ items: Schema.enumString({ enum: [...answerEnum] }) }) },
})
export const probeBatchZod = (n: number) => z.object({ answers: z.array(z.enum(answerEnum)).length(n) })

export function probeBatchPrompt(questions: Question[]): string {
  return `${numbered(questions)}

Answer each question with A, B, C, D or unsure. Return "answers" with exactly ${questions.length} items,
in the same order as the questions.`
}

// Reason first, then answer: the model finds its lesson evidence before committing to a letter.
export const pipAnswerBatchSchema = Schema.object({
  properties: {
    answers: Schema.array({
      items: Schema.object({
        properties: {
          reason: Schema.string(),
          answer: Schema.enumString({ enum: [...answerEnum] }),
        },
        propertyOrdering: ['reason', 'answer'],
      }),
    }),
  },
})
export const pipAnswerBatchZod = (n: number) => z.object({ answers: z.array(pipAnswerZod).length(n) })

export function pipExamBatchPrompt(lesson: string, questions: Question[]): string {
  return `LESSON:
"""
${lesson.trim() || '(empty)'}
"""

QUESTIONS:
${numbered(questions)}

Answer each question on its own, like a student who only studied this lesson:
- First find the part of the lesson that relates to the question. Write it as "reason": one short line
  that quotes or paraphrases the lesson, for example "You said heavier things fall faster."
- Then pick the option that the lesson leads to. Apply the lesson's rules and examples to new situations,
  the way a student would. Follow the lesson even if you believe it is wrong.
- Only if nothing in the lesson relates to the question, the reason is "You did not teach me this." and
  the answer is unsure.
Return "answers" with exactly ${questions.length} items, in the same order as the questions.`
}

// ---------- Photo of notes (prefer device, image input) ----------

export const photoNotesSchema = Schema.object({
  properties: { readable: Schema.boolean(), text: Schema.string() },
})
export const photoNotesZod = z.object({ readable: z.boolean(), text: z.string() })

export function photoNotesPrompt(topic: string): string {
  const override = rcString('prompt_photo_notes')
  if (override) return override.replace('{topic}', topic)
  return `This photo shows a learner's own notes about "${topic}" (handwritten, printed, or a whiteboard).
Copy the notes into plain text:
- Keep the learner's own words and order. Fix only obvious spelling slips.
- Turn bullet points and arrows into short sentences, for example "heavy -> sinks" becomes "Heavy things sink."
- Never add facts, explanations or corrections that are not in the photo, even if the notes are wrong.
- Skip doodles, dates and page numbers.
If the photo has no readable notes, set readable to false and text to "".`
}

// ---------- Raise hand (prefer device) ----------

export const raiseHandSchema = Schema.object({
  properties: { confused: Schema.boolean(), question: Schema.string() },
})
export const raiseHandZod = z.object({ confused: z.boolean(), question: z.string() })

export function raiseHandPrompt(topic: string, lesson: string): string {
  return `Your teacher is teaching you "${topic}". Here is the lesson so far:
"""
${lesson.trim()}
"""
Raise your hand only if something stops you from understanding the main idea:
- a key word for this topic that is used but never explained,
- two parts of the lesson that contradict each other, or
- a vague reference like "the thing I said before".
Everyday words (like weight, mass, water, light, air) do not need explaining. Do not ask for more detail
just to be curious. If the main idea is clear, set confused to false and question to "".
If you raise your hand, set confused to true and ask ONE short question (under 15 words) like a student.`
}

// ---------- Tutor hint (prefer cloud) ----------

export const hintSchema = Schema.object({
  properties: { gap: Schema.string(), question: Schema.string() },
})
export const hintZod = z.object({ gap: z.string().min(3), question: z.string().min(3) })

export type HintStyle = 'socratic' | 'worked_example'

const HINT_RETURN: Record<HintStyle, string> = {
  socratic: `- question: ONE Socratic question that leads the learner to fix it. Never state the correct answer.`,
  worked_example: `- question: a worked example in at most 3 short sentences. Pick a DIFFERENT, parallel situation (not one
  from the exam), show how the idea applies there, then ask the learner to use the same idea in their lesson.
  Never state the answer to any exam question.`,
}

export function hintPrompt(topic: string, lesson: string, mistakes: string, style: HintStyle = 'socratic'): string {
  const override = rcString('prompt_hint')
  const base =
    override ||
    `You are a patient tutor. A learner taught a small AI student about "{topic}". The student then failed
some exam questions. The student only knows what the lesson says, so each mistake points to a gap or
error in the lesson.

LESSON:
"""
{lesson}
"""

MISTAKES (grouped by misconception):
{mistakes}

Return:
- gap: one sentence naming the single biggest gap or error in the lesson. Address the learner as "your lesson".
${HINT_RETURN[style]}
Plain English. No em dashes.`
  return base.replace('{topic}', topic).replace('{lesson}', lesson.trim()).replace('{mistakes}', mistakes)
}

// Extra features' prompts and schemas.
export * from './extras'
