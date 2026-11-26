// Ignorance probe: ONLY_ON_DEVICE. Measures what Nano already knows with NO lesson.
// A cloud fallback would make this meaningless, so the mode never falls back.
//
// Cloud stand-in sessions: a big cloud model knows most topics, so a bare "do you know this?"
// probe would drop nearly everything. Instead the stand-in takes the pre-test AS PIP (lesson-only
// persona) with an empty lesson, in one batched call. Questions it still answers correctly are
// ones it would leak, so they are dropped.
import { pool, runCall, PipAIError } from './client'
import {
  PROBE_SYSTEM,
  persona,
  pipAnswerBatchSchema,
  pipAnswerBatchZod,
  pipAnswerSchema,
  pipAnswerZod,
  pipExamBatchPrompt,
  pipExamPrompt,
  probePrompt,
  probeSchema,
  probeZod,
} from './prompts'
import { filterProbe, type PipAnswer, type Question } from './scoring'
import { learnerCloudModel, learnerMode, type Learner } from './learner'
import { rcNumber, rcString } from '../config/remote'

export interface ProbeResult {
  survivors: Question[]
  samples: Record<string, PipAnswer[]>
}

/** More than this share of failed calls means the probe is not trustworthy. */
const MAX_FAILED_SHARE = 0.25

export async function probe(
  questions: Question[],
  learner: Learner,
  onProgress?: (done: number, total: number) => void,
): Promise<ProbeResult> {
  if (learner !== 'device') return probeStandIn(questions, onProgress)
  const style = rcString('probe_style') === 'persona' ? 'persona' : 'bare'
  return probeOnDevice(questions, { style }, onProgress)
}

export interface DeviceProbeOptions {
  /**
   * "bare": ask Nano plainly whether it knows the answer.
   * "persona": ask Pip (lesson-only persona) with an EMPTY lesson, exactly like the exam does.
   * That measures whether Pip would leak the answer without being taught it.
   */
  style: 'bare' | 'persona'
  /** persona text for the "persona" style; defaults to the live persona */
  system?: string
}

export async function probeOnDevice(
  questions: Question[],
  opts: DeviceProbeOptions,
  onProgress?: (done: number, total: number) => void,
): Promise<ProbeResult> {
  const n = rcNumber('samples_per_question')
  const minMisses = rcNumber('ignorance_threshold')
  const ask =
    opts.style === 'persona'
      ? async (q: Question): Promise<PipAnswer> => {
          const spec = {
            key: 'probe_persona',
            mode: learnerMode('device'),
            cloudModel: learnerCloudModel(),
            system: opts.system ?? persona(),
            schema: pipAnswerSchema,
            mime: 'application/json' as const,
            temperature: 1,
          }
          return (await runCall('probe', spec, pipExamPrompt('', q), pipAnswerZod)).data.answer
        }
      : async (q: Question): Promise<PipAnswer> => {
          const spec = {
            key: 'probe',
            mode: learnerMode('device'),
            cloudModel: learnerCloudModel(),
            system: PROBE_SYSTEM,
            schema: probeSchema,
            mime: 'text/x.enum' as const,
            temperature: 1,
          }
          return (await runCall('probe', spec, probePrompt(q), probeZod)).data
        }
  const total = questions.length * n
  let done = 0
  let failed = 0
  let lastError: unknown = null
  const samples: Record<string, PipAnswer[]> = {}
  await pool(questions, 1, async (q) => {
    const answers: PipAnswer[] = []
    for (let i = 0; i < n; i++) {
      // A failed sample is dropped, never counted as "unsure": that would fake ignorance.
      try {
        answers.push(await ask(q))
      } catch (e) {
        failed++
        lastError = e
        // Log every failed sample with its real reason (on-device errors never reach the network log).
        console.warn(`[pip] pre-test sample failed (${failed} so far)`, q.id, String((e as Error)?.message ?? e))
      }
      onProgress?.(++done, total)
    }
    samples[q.id] = answers
  })
  if (failed > total * MAX_FAILED_SHARE) throw failure(lastError, 'Pip could not finish the pre-test. Please try again.')
  // A question needs `minMisses` real misses; with dropped samples it must still reach the bar.
  return { survivors: filterProbe(questions, samples, minMisses), samples }
}

async function probeStandIn(questions: Question[], onProgress?: (done: number, total: number) => void): Promise<ProbeResult> {
  const n = Math.max(1, rcNumber('standin_samples'))
  const spec = {
    key: 'probe_standin',
    mode: learnerMode('standin'),
    cloudModel: learnerCloudModel(),
    system: persona(),
    schema: pipAnswerBatchSchema,
    mime: 'application/json' as const,
    temperature: 0,
  }
  const samples: Record<string, PipAnswer[]> = Object.fromEntries(questions.map((q) => [q.id, []]))
  onProgress?.(0, n)
  for (let i = 0; i < n; i++) {
    const r = await runCall('probe', spec, pipExamBatchPrompt('', questions), pipAnswerBatchZod(questions.length))
    r.data.answers.forEach((a, j) => samples[questions[j]!.id]!.push(a.answer))
    onProgress?.(i + 1, n)
  }
  // Majority of samples must miss: with 1 sample, one miss is enough.
  return { survivors: filterProbe(questions, samples, Math.floor(n / 2) + 1), samples }
}

function failure(e: unknown, fallback: string): PipAIError {
  return e instanceof PipAIError ? e : new PipAIError(String((e as Error)?.message ?? e), fallback)
}
