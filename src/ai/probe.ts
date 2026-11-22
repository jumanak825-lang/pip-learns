// Ignorance probe: ONLY_ON_DEVICE. Measures what Nano already knows with NO lesson.
// A cloud fallback would make this meaningless, so the mode never falls back.
// In stand-in sessions the same stand-in learner is probed, so the exam stays consistent.
import { pool, runCall } from './client'
import { PROBE_SYSTEM, probePrompt, probeSchema, probeZod } from './prompts'
import { filterProbe, type PipAnswer, type Question } from './scoring'
import { learnerCloudModel, learnerMode, type Learner } from './learner'
import { rcNumber } from '../config/remote'

export interface ProbeResult {
  survivors: Question[]
  samples: Record<string, PipAnswer[]>
}

export async function probe(
  questions: Question[],
  learner: Learner,
  onProgress?: (done: number, total: number) => void,
): Promise<ProbeResult> {
  const n = rcNumber('samples_per_question')
  const minMisses = rcNumber('ignorance_threshold')
  const spec = {
    key: 'probe',
    mode: learnerMode(learner),
    cloudModel: learnerCloudModel(),
    system: PROBE_SYSTEM,
    schema: probeSchema,
    mime: 'text/x.enum' as const,
    temperature: 1,
  }
  const total = questions.length * n
  let done = 0
  const samples: Record<string, PipAnswer[]> = {}
  await pool(questions, learner === 'device' ? 1 : 4, async (q) => {
    const answers: PipAnswer[] = []
    for (let i = 0; i < n; i++) {
      try {
        const r = await runCall('probe', spec, probePrompt(q), probeZod)
        answers.push(r.data)
      } catch {
        answers.push('unsure')
      }
      onProgress?.(++done, total)
    }
    samples[q.id] = answers
  })
  return { survivors: filterProbe(questions, samples, minMisses), samples }
}
