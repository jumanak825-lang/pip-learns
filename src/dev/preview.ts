// Dev only: open any screen with synthetic state, e.g. /?preview=feedback.
// Used for the design pass. Never shipped in production builds.
import type { State, Screen } from '../state'
import { PACKS } from '../data/packs'
import type { ExamAnswer } from '../ai/scoring'
import { recordCall } from '../lib/telemetry'

let seeded = false

export function previewState(base: State): State {
  if (!import.meta.env.DEV) return base
  const screen = new URLSearchParams(location.search).get('preview') as Screen | null
  if (!screen) return base
  const pack = PACKS[0]!
  const exam = pack.questions.slice(0, 12)
  const fake = (correctEvery: number): ExamAnswer[] =>
    exam.map((q, i) => {
      const ok = i % correctEvery !== 0
      const answer = ok ? (['A', 'B', 'C', 'D'] as const)[q.correct]! : i % 3 === 0 ? 'unsure' : (['A', 'B', 'C', 'D'] as const)[(q.correct + 1) % 4]!
      return {
        qid: q.id,
        answer,
        correct: ok,
        reason: ok ? 'You said things float when they are less dense than water.' : answer === 'unsure' ? 'You did not teach me this.' : 'You said heavy things sink.',
        votes: 3,
        inferenceSource: 'ON_DEVICE',
      }
    })
  if (!seeded) for (let i = 0; i < 40; i++) recordCall({ stage: 'pip_exam', source: 'ON_DEVICE', ms: 600 + (i % 7) * 40, ok: true })
  if (!seeded) for (let i = 0; i < 6; i++) recordCall({ stage: 'raise_hand', source: 'ON_DEVICE', ms: 420, ok: true })
  if (!seeded) recordCall({ stage: 'build_exam', source: 'IN_CLOUD', ms: 5200, ok: true })
  if (!seeded) recordCall({ stage: 'hint', source: 'IN_CLOUD', ms: 1900, ok: true })
  seeded = true
  const a1 = fake(2)
  // /?preview=feedback&pass=1 shows a passed attempt (Hall of lessons, viva).
  const a2 = new URLSearchParams(location.search).has('pass') ? fake(1000) : fake(3)
  return {
    ...base,
    screen,
    uid: 'preview',
    nano: 'available',
    learner: 'device',
    packId: pack.id,
    topic: pack.topic,
    exam,
    pretestWrong: 11,
    lesson: pack.sampleLesson,
    live: screen === 'live' ? 'FLT7KQ' : null,
    attempts:
      screen === 'feedback'
        ? [
            { n: 1, score: a1.filter((a) => a.correct).length, total: 12, answers: a1, lesson: pack.sampleLesson, hint: null },
            {
              n: 2,
              score: a2.filter((a) => a.correct).length,
              total: 12,
              answers: a2,
              lesson: pack.sampleLesson,
              hint: {
                gap: 'Your lesson says heavy things sink, but never explains why a heavy steel ship floats.',
                question: 'What does a ship have inside it that a steel nail does not?',
              },
              marks: MARKS,
            },
          ]
        : screen === 'teach'
          ? [{ n: 1, score: a1.filter((a) => a.correct).length, total: 12, answers: a1, lesson: pack.sampleLesson, hint: null, marks: MARKS }]
          : [],
  }
}

// Synthetic tutor function calls for the preview (sentence indexes into the sample lesson).
const MARKS = {
  highlights: [
    { sentence: 0, why: 'Does weight alone decide if something sinks?' },
    { sentence: 2, why: 'What about the water the object pushes aside?' },
  ],
  practice: [
    {
      stem: 'A huge log and a small pebble go in a pond. Which floats?',
      options: ['The pebble, it is lighter', 'The log, it is less dense than water', 'Both sink', 'Neither, they hover'] as [string, string, string, string],
      correct: 1,
      explain: 'Floating depends on density compared to water, not on total weight.',
    },
  ],
}
