// Class report for teachers: ONLY_IN_CLOUD through Firebase AI Logic.
// Turns a class's misconception counts into a short summary and one idea for the next lesson.
// Uses class totals only, never a student's lesson text.
import { Schema } from 'firebase/ai'
import { z } from 'zod'
import { InferenceMode, runCall, type CallResult } from './client'
import { humanTag } from './scoring'
import { rcNumber, rcString } from '../config/remote'

export interface ClassReport {
  summary: string
  nextStep: string
}

const schema = Schema.object({ properties: { summary: Schema.string(), nextStep: Schema.string() } })
const zod = z.object({ summary: z.string().min(10), nextStep: z.string().min(5) })

/** Biggest misconceptions first, without the catch-all bucket. */
export function topMisconceptions(stats: Record<string, number>, n = 5): [string, number][] {
  return Object.entries(stats)
    .filter(([k, v]) => k !== 'other' && typeof v === 'number' && v > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
}

export function classReport(topic: string, stats: Record<string, number>): Promise<CallResult<ClassReport>> {
  const lines = topMisconceptions(stats)
    .map(([tag, n]) => `- ${tag === 'not-covered' ? 'Left out of the lesson' : humanTag(tag)}: ${n}`)
    .join('\n')
  return runCall(
    'class_report',
    {
      key: 'class_report',
      mode: InferenceMode.ONLY_IN_CLOUD,
      cloudModel: rcString('cloud_model_hint'),
      schema,
      mime: 'application/json',
      thinkingBudget: rcNumber('thinking_budget_hint'),
    },
    `You help a teacher. Students taught a small AI student about "${topic}". These are the most common
misconceptions in their lessons (count of student exams that showed each one):
${lines}

Return:
- summary: two or three plain sentences on what the class mostly gets wrong.
- nextStep: one concrete idea for the next lesson.
Never mention individual students. Plain English. No em dashes.`,
    zod,
  )
}
