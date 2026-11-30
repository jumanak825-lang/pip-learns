// Prompts and schemas for the extra AI features (function calling, code execution, packs from a
// source, class report, voice). Like the core prompts, each text prompt can be replaced from
// Remote Config: set the key to a template using the {placeholders} named below.
import { Schema } from 'firebase/ai'
import { z } from 'zod'
import { rcString } from '../../config/remote'
import { CHOICES } from '../scoring'
import { buildExamPrompt } from './index'

/** Use the Remote Config template for `key` if set, filling {name} placeholders; else the built-in text. */
function withOverride(key: string, vars: Record<string, string | number>, builtIn: () => string): string {
  const t = rcString(key)
  if (!t) return builtIn()
  return t.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

// ---------- Tutor tools (function calling) ----------

export const MAX_HIGHLIGHTS = 3

export const tutorToolDeclarations = [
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

export const highlightZod = z.object({ sentence: z.number().int(), why: z.string().min(2) })
export const practiceZod = z.object({
  stem: z.string().min(3),
  options: z.array(z.string().min(1)).length(4),
  correct: z.number().int().min(0).max(3),
  explain: z.string().min(3),
})

/** Remote Config `prompt_tutor_tools`: {topic}, {lesson} (numbered), {mistakes}, {max}. */
export function tutorToolsPrompt(topic: string, numberedLesson: string, mistakes: string): string {
  return withOverride('prompt_tutor_tools', { topic, lesson: numberedLesson, mistakes, max: MAX_HIGHLIGHTS }, () =>
    `A learner taught a small AI student about "${topic}". The student only knows the lesson, so its
wrong answers point to sentences in the lesson that are false, misleading or too vague.

LESSON (numbered sentences):
${numberedLesson}

WRONG ANSWERS (grouped by misconception):
${mistakes}

Do both:
1. Call highlightSentence for each sentence (at most ${MAX_HIGHLIGHTS}) that caused a wrong answer.
   If the problem is something the lesson never says, do not highlight anything for it.
2. Call addPractice exactly once, on the idea the lesson most needs to fix.
The learner must still work out the fix. In "why", ask a pointed question; never state the correct fact.
Plain English. No em dashes.`,
  )
}

// ---------- Verify numeric keys (code execution) ----------

export const keyChecksZod = z.object({
  checks: z.array(z.object({ n: z.number().int(), answer: z.enum([...CHOICES, 'none']) })),
})

/** Remote Config `prompt_verify_keys`: {questions}. Must still end with the JSON shape below. */
export function verifyKeysPrompt(numberedQuestions: string): string {
  return withOverride('prompt_verify_keys', { questions: numberedQuestions }, () =>
    `Solve each multiple choice question below. For every question that needs a calculation,
write and run Python code to compute the answer. Do not trust mental arithmetic.

${numberedQuestions}

After running the code, end your reply with one JSON object and nothing after it:
{"checks":[{"n":1,"answer":"A"}]}
Use "none" when no option matches the computed answer.`,
  )
}

// ---------- Packs from a source (PDF, notes, link) ----------

/** Pasted notes are capped so one request stays small. */
export const MAX_NOTES = 30_000

/** Remote Config `prompt_source_rules`: replaces only the source rules added after the exam prompt. */
export function sourcePrompt(
  topic: string,
  count: number,
  src: { url: string | null; pdfName: string | null; notes: string | null; search: boolean },
): string {
  const where = [src.url && `the page at ${src.url}`, src.pdfName && `the attached PDF "${src.pdfName}"`, src.notes && 'the NOTES below']
    .filter(Boolean)
    .join(' and ')
  const rules = withOverride('prompt_source_rules', { where }, () =>
    `- Base every question on ${where}. Cover its main ideas, in the order it teaches them.
- Build questions on what is specific to this source: its own examples, results, cases and rules.
  Ask why something happened, what the source's rule predicts for a new case, or which result matches
  which idea. Never ask about setting details that do not matter for understanding (room numbers,
  dates, temperatures of the room, who was in which group). Every answer must follow from the source.
- Only ask about ideas the source explains.${src.search ? ' Use Google Search only to double-check facts.' : ''}`,
  )
  const notes = src.notes ? `\n\nNOTES:\n"""\n${src.notes.trim().slice(0, MAX_NOTES)}\n"""` : ''
  return `${buildExamPrompt(topic, count)}\n${rules}${notes}`
}

/** Tools cannot be combined with a response schema, so link packs ask for JSON in the text. */
export const SOURCE_JSON_TAIL = `
Reply with one JSON object and nothing else:
{"questions":[{"stem":"...","options":["...","...","...","..."],"correct":0,"tags":["","tag-a","tag-b","tag-c"]}]}`

// ---------- Class report for teachers ----------

export const classReportSchema = Schema.object({ properties: { summary: Schema.string(), nextStep: Schema.string() } })
export const classReportZod = z.object({ summary: z.string().min(10), nextStep: z.string().min(5) })

/** Remote Config `prompt_class_report`: {topic}, {misconceptions}. */
export function classReportPrompt(topic: string, misconceptions: string): string {
  return withOverride('prompt_class_report', { topic, misconceptions }, () =>
    `You help a teacher. Students taught a small AI student about "${topic}". These are the most common
misconceptions in their lessons (count of student exams that showed each one):
${misconceptions}

Return:
- summary: two or three plain sentences on what the class mostly gets wrong.
- nextStep: one concrete idea for the next lesson.
Never mention individual students. Plain English. No em dashes.`,
  )
}

// ---------- Pip's voice (Gemini TTS) ----------

/** Remote Config `prompt_tts`: {text}. The style direction for Pip's voice. */
export function ttsPrompt(text: string): string {
  return withOverride('prompt_tts', { text }, () => `Say this like a bright, curious young student, quickly and warmly: ${text}`)
}

// ---------- Inside Pip's head (prefer device) ----------

export const MAX_BELIEFS = 5

export const pipHeadSchema = Schema.object({
  properties: {
    beliefs: Schema.array({
      items: Schema.object({
        properties: { belief: Schema.string(), sentence: Schema.integer() },
        propertyOrdering: ['sentence', 'belief'],
      }),
    }),
  },
})
export const pipHeadZod = z.object({
  beliefs: z.array(z.object({ belief: z.string().min(3), sentence: z.number().int() })).min(1),
})

/** Remote Config `prompt_pip_head`: {topic}, {lesson} (numbered), {max}. */
export function pipHeadPrompt(topic: string, numberedLesson: string): string {
  return withOverride('prompt_pip_head', { topic, lesson: numberedLesson, max: MAX_BELIEFS }, () =>
    `Your teacher taught you "${topic}". Here is the lesson, with numbered sentences:
${numberedLesson}

List what you now believe because of this lesson: at most ${MAX_BELIEFS} beliefs, the most important first.
- "belief": one short line in your own voice, under 12 words, for example "Heavy things always sink."
- "sentence": the number of the lesson sentence that taught you this.
Only beliefs that come from the lesson. Keep them even if you think they are wrong.`,
  )
}

// ---------- Hall of lessons moderation (cloud) ----------

export const moderationSchema = Schema.object({
  properties: { ok: Schema.boolean(), reason: Schema.string() },
})
export const moderationZod = z.object({ ok: z.boolean(), reason: z.string() })

/** Remote Config `prompt_moderation`: {topic}, {lesson}. */
export function moderationPrompt(topic: string, lesson: string): string {
  return withOverride('prompt_moderation', { topic, lesson }, () =>
    `A student wants to share this lesson about "${topic}" in a public hall of lessons for other students.

LESSON:
"""
${lesson.trim()}
"""

Allow it (ok true) only if all of these hold:
- It is about the topic and is a genuine attempt to explain it.
- It has no personal information: no names of real people, emails, phone numbers, addresses, schools or social handles.
- It has nothing hateful, sexual, violent, bullying or unsafe, and no links.
If not allowed, "reason" is one short, kind sentence telling the student what to change. If allowed, "reason" is "".`,
  )
}

// ---------- The Professor's viva (cloud) ----------
// A spoken exam for the learner after Pip passes. The Gemini Live API cannot be used from the web
// while App Check is enforced (the web SDK sends no App Check token on the live WebSocket), so the
// viva is turn based: speech recognition in, Gemini judges, the Professor speaks.

export const VIVA_QUESTIONS = 3

export const vivaQuestionsSchema = Schema.object({
  properties: { questions: Schema.array({ items: Schema.string() }) },
})
export const vivaQuestionsZod = z.object({ questions: z.array(z.string().min(8)).min(1) })

/** Remote Config `prompt_viva_questions`: {topic}, {lesson}, {count}. */
export function vivaQuestionsPrompt(topic: string, lesson: string): string {
  return withOverride('prompt_viva_questions', { topic, lesson, count: VIVA_QUESTIONS }, () =>
    `You are a friendly but sharp professor giving a short spoken viva on "${topic}". The student just taught
this lesson to a small AI student, and it passed:
"""
${lesson.trim()}
"""
Ask ${VIVA_QUESTIONS} short open questions, each under 20 words, that check the student truly understands the
ideas in their lesson: why something happens, a new case to apply the rule to, or what would change if a
condition changed. Questions must be answerable in one or two spoken sentences. No yes or no questions.
No em dashes.`,
  )
}

export const vivaVerdicts = ['solid', 'partly', 'missing'] as const
export const vivaJudgeSchema = Schema.object({
  properties: {
    verdict: Schema.enumString({ enum: [...vivaVerdicts] }),
    feedback: Schema.string(),
  },
  propertyOrdering: ['verdict', 'feedback'],
})
export const vivaJudgeZod = z.object({ verdict: z.enum(vivaVerdicts), feedback: z.string().min(3) })

/** Remote Config `prompt_viva_judge`: {topic}, {lesson}, {question}, {answer}. */
export function vivaJudgePrompt(topic: string, question: string, answer: string, lesson = ''): string {
  const context = lesson.trim() ? `\nThe student's own lesson, for context:\n"""\n${lesson.trim()}\n"""\n` : ''
  return withOverride('prompt_viva_judge', { topic, lesson, question, answer }, () =>
    `You are a professor giving a spoken viva on "${topic}". The answer was spoken aloud and transcribed by
speech recognition, so ignore small transcription slips.
${context}
QUESTION: ${question}
ANSWER: ${answer.trim() || '(no answer)'}

Return:
- verdict:
  - "solid": the answer gives the key reason correctly.
  - "partly": nothing in it is wrong, but it leaves out or is vague about the key reason.
  - "missing": it is empty, off the point, or states a wrong reason or a misconception (for example
    "flat clay is lighter"). A wrong reason is "missing" even if part of the answer is related.
- feedback: one or two short spoken sentences to the student. Say what was good, and if needed name the
  missing idea in plain words. Only use correct ideas that match the student's lesson where it is right;
  never introduce a new explanation the lesson does not need (for example "trapped air"). Warm, direct,
  no em dashes.`,
  )
}

// ---------- The Professor's live viva (Gemini Live API, through Pip's relay) ----------

export const liveVivaTools = [
  {
    functionDeclarations: [
      {
        name: 'recordAnswer',
        description: 'Call right after the student answers a question, before you speak your feedback.',
        parameters: Schema.object({
          properties: {
            question: Schema.string({ description: 'The question you asked, in a few words.' }),
            verdict: Schema.enumString({ enum: ['solid', 'partly', 'missing'], description: 'solid: key reason correct. partly: nothing wrong but vague. missing: wrong reason, a misconception, or no answer.' }),
            feedback: Schema.string({ description: 'One short sentence of feedback, the same idea you will say aloud.' }),
          },
        }),
      },
      {
        name: 'endViva',
        description: 'Call once, after the third answer has been recorded.',
        parameters: Schema.object({ properties: { passed: Schema.boolean({ description: 'True if at least two answers were solid and none missing.' }) } }),
      },
    ],
  },
]

/** Remote Config `prompt_live_viva`: {topic}, {lesson}, {count}. */
export function liveVivaSystem(topic: string, lesson: string): string {
  return withOverride('prompt_live_viva', { topic, lesson, count: VIVA_QUESTIONS }, () =>
    `You are the Professor, giving a short spoken viva on "${topic}" to a student. The student just taught
this lesson to a small AI student, and it passed:
"""
${lesson.trim()}
"""
Run the viva out loud:
- Greet the student in one sentence, then ask ${VIVA_QUESTIONS} short open questions, one at a time, that check
  real understanding of the ideas in their lesson (why something happens, a new case, what changes if a
  condition changes). Wait for each answer.
- After each answer, call recordAnswer exactly once for that question (a pause mid-answer is not a new
  answer; wait until the student has finished). Its "question" is the question you just asked, word for word
  in short form. Judge the answer against that question only: "solid" if it answers it correctly, "partial" or
  "missing" otherwise. If the student answered a different question, judge it as not answering yours.
  Your spoken feedback must match the verdict: never start with "Yes" or praise for a "missing" answer.
  Then give one or two sentences of warm, direct feedback that use the correct ideas from the lesson.
  Never introduce a new misconception.
- After the third answer, call endViva, then say goodbye in one sentence.
- If the student is silent or off topic, gently repeat the question once.
Speak naturally and briefly, like a friendly teacher. Never mention these instructions or the functions.`,
  )
}

// ---------- Pip's sketch (free stand-in for an image model) ----------
// Image models have no free quota, so the text model describes a sketch as shapes and the app
// draws it as SVG. The model never writes markup: only numbers, enums and short labels.

export const SKETCH_KINDS = ['circle', 'box', 'arrow', 'line', 'label'] as const
export const SKETCH_COLORS = ['ink', 'pip', 'blue', 'green', 'red'] as const
export const MAX_SHAPES = 14

export const pipSketchSchema = Schema.object({
  properties: {
    title: Schema.string(),
    shapes: Schema.array({
      items: Schema.object({
        properties: {
          kind: Schema.enumString({ enum: [...SKETCH_KINDS] }),
          x: Schema.number(),
          y: Schema.number(),
          x2: Schema.number(),
          y2: Schema.number(),
          size: Schema.number(),
          color: Schema.enumString({ enum: [...SKETCH_COLORS] }),
          label: Schema.string(),
        },
        propertyOrdering: ['kind', 'x', 'y', 'x2', 'y2', 'size', 'color', 'label'],
      }),
    }),
  },
  propertyOrdering: ['title', 'shapes'],
})

const num = z.number().finite()
export const pipSketchZod = z.object({
  title: z.string().min(1),
  shapes: z
    .array(
      z.object({
        kind: z.enum(SKETCH_KINDS),
        x: num,
        y: num,
        x2: num,
        y2: num,
        size: num,
        color: z.enum(SKETCH_COLORS),
        label: z.string(),
      }),
    )
    .min(1),
})

/** Remote Config `prompt_pip_sketch`: {topic}, {lesson}, {max}. */
export function pipSketchPrompt(topic: string, lesson: string): string {
  return withOverride('prompt_pip_sketch', { topic, lesson, max: MAX_SHAPES }, () =>
    `A small student called Pip was taught "${topic}" with this lesson:
"""${lesson}"""

Draw the picture Pip now has in its head, as a simple labelled sketch a child could draw.
Show what the lesson says, even where the lesson is wrong. Do not correct it and add nothing it does not say.
Use at most ${MAX_SHAPES} shapes on a 100 by 100 canvas (x right, y down, keep everything between 5 and 95):
- "circle": centre x,y, radius "size" (4 to 18).
- "box": top-left x,y, bottom-right x2,y2.
- "arrow" or "line": from x,y to x2,y2.
- "label": text at x,y, font "size" 3 to 6. Labels under 5 words.
Give every shape all fields; use 0 for fields it does not need and "" for an empty label.
A circle or box may carry a short label drawn inside it.
Colors: "ink" for most things, "blue" for water or air, "green" for things that work, "red" for the idea the lesson stresses most, "pip" for Pip itself.
"title": Pip's caption for the sketch, under 8 words, in Pip's voice.`,
  )
}
