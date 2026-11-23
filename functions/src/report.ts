// Genkit flow: turn a class's misconception counts into a short, practical report for the teacher.
// Runs on Vertex AI with the function's service account (no API key in code).
import { genkit, z } from 'genkit'
import { vertexAI } from '@genkit-ai/google-genai'
import { topTags, weekKey } from './tags.js'

const ai = genkit({ plugins: [vertexAI({ location: 'global' })] })

const ReportOut = z.object({
  summary: z.string().describe('Two or three plain sentences for the teacher. No em dashes.'),
  nextStep: z.string().describe('One concrete idea for the next lesson.'),
})

export const reportFlow = ai.defineFlow(
  {
    name: 'teacherReport',
    inputSchema: z.object({ topic: z.string(), stats: z.record(z.string(), z.number()), model: z.string() }),
    outputSchema: ReportOut.extend({ week: z.string(), top: z.array(z.tuple([z.string(), z.number()])) }),
  },
  async ({ topic, stats, model }) => {
    const top = topTags(stats)
    const lines = top.map(([tag, n]) => `- ${tag === 'not-covered' ? 'left out of the lesson' : tag.replace(/-/g, ' ')}: ${n}`).join('\n')
    const { output } = await ai.generate({
      model: vertexAI.model(model),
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
