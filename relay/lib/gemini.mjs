// Server-side Gemini through Genkit and the free Gemini Developer API (GEMINI_API_KEY, from AI
// Studio; never committed). The browser still uses Firebase AI Logic for every user-facing call;
// this is only for server jobs: embeddings for vector search, group labels and teacher reports.
import { genkit, z } from 'genkit'
import { googleAI } from '@genkit-ai/google-genai'
import { topTags, weekKey } from './shared.mjs'

export const hasGemini = () => Boolean(process.env.GEMINI_API_KEY)
/** Firestore vectors allow up to 2048 dimensions; 768 keeps storage and queries small. */
export const EMBED_DIM = 768

let ai = null
function kit() {
  if (!ai) ai = genkit({ plugins: [googleAI({ apiKey: process.env.GEMINI_API_KEY })] })
  return ai
}

export async function embed(text) {
  const r = await kit().embed({
    embedder: googleAI.embedder(process.env.EMBED_MODEL || 'gemini-embedding-001'),
    content: text.slice(0, 8000),
    options: { outputDimensionality: EMBED_DIM, taskType: 'CLUSTERING' },
  })
  const v = r[0]?.embedding
  if (!Array.isArray(v) || v.length !== EMBED_DIM) throw new Error(`embedding has ${v?.length} dimensions`)
  return v
}

const Label = z.object({ label: z.string().describe('Under 12 words. What these explanations have in common. No quotes from students, no names, no em dashes.') })

/** A short, anonymous description of a group of student explanations. Never quotes them. */
export async function groupLabel(model, topic, lessons) {
  const sample = lessons.slice(0, 6).map((l, i) => `Explanation ${i + 1}:\n${l.slice(0, 1200)}`).join('\n\n')
  const { output } = await kit().generate({
    model: googleAI.model(model),
    prompt: `Students explained "${topic}" to a small AI student. These explanations were grouped because they are similar.
${sample}

In under 12 words, say what idea or approach they share (for example "Say heavy things sink, never mention water pushed aside").
Do not quote the students. No names. No em dashes.`,
    output: { schema: Label },
  })
  return output?.label?.trim() || 'Similar explanations'
}

const ReportOut = z.object({
  summary: z.string().describe('Two or three plain sentences for the teacher. No em dashes.'),
  nextStep: z.string().describe('One concrete idea for the next lesson.'),
})

/** Genkit flow: a class's misconception counts become a short, practical report for the teacher. */
let flow = null
export function reportFlow() {
  if (flow) return flow
  flow = kit().defineFlow(
    {
      name: 'teacherReport',
      inputSchema: z.object({ topic: z.string(), stats: z.record(z.string(), z.number()), model: z.string() }),
      outputSchema: ReportOut.extend({ week: z.string(), top: z.array(z.tuple([z.string(), z.number()])) }),
    },
    async ({ topic, stats, model }) => {
      const top = topTags(stats)
      const lines = top.map(([tag, n]) => `- ${tag === 'not-covered' ? 'left out of the lesson' : tag.replace(/-/g, ' ')}: ${n}`).join('\n')
      const { output } = await kit().generate({
        model: googleAI.model(model),
        prompt: `You help a teacher. Students taught a small AI student about "${topic}". These are the most common
misconceptions in their lessons this week (count of student exams):
${lines}

Write a short report: what the class mostly gets wrong, and one concrete idea for the next lesson.
Never mention individual students. Plain English. No em dashes.`,
        output: { schema: ReportOut },
      })
      if (!output) throw new Error('No report')
      return { ...output, week: weekKey(new Date()), top }
    },
  )
  return flow
}
