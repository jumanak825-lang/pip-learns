// Pip's exam: ONLY_ON_DEVICE (or the cloud stand-in for the whole session).
// On device: N samples per question, majority vote. Cloud stand-in: one batched call.
// Scoring always comes from one learner; a failed call is never scored as "unsure".
import { runCall, PipAIError } from './client'
import { persona, pipAnswerBatchSchema, pipAnswerBatchZod, pipAnswerSchema, pipAnswerZod, pipExamBatchPrompt, pipExamPrompt } from './prompts'
import { isCorrect, majorityVote, type ExamAnswer, type PipAnswer, type Question } from './scoring'
import { learnerCloudModel, learnerMode, type Learner } from './learner'
import { rcNumber } from '../config/remote'
import { traced } from '../firebase'
import { sleep } from '../lib/utils'

export async function askPip(
  lesson: string,
  q: Question,
  learner: Learner,
  samplesN = rcNumber('samples_per_question'),
  systemOverride?: string,
): Promise<ExamAnswer> {
  const spec = {
    key: 'pip_exam',
    mode: learnerMode(learner),
    cloudModel: learnerCloudModel(),
    system: systemOverride ?? persona(),
    schema: pipAnswerSchema,
    mime: 'application/json' as const,
    temperature: 1,
  }
  const results: { answer: PipAnswer; reason: string; source: ExamAnswer['inferenceSource'] }[] = []
  let lastError: unknown = null
  for (let i = 0; i < samplesN; i++) {
    try {
      const r = await runCall('pip_exam', spec, pipExamPrompt(lesson, q), pipAnswerZod)
      results.push({ answer: r.data.answer, reason: r.data.reason, source: r.source })
    } catch (e) {
      lastError = e
    }
  }
  // Need a majority of the planned samples to be real answers, or the vote means nothing.
  if (results.length * 2 <= samplesN) {
    throw lastError instanceof PipAIError ? lastError : new PipAIError(String(lastError), 'Pip could not answer. Please try again.')
  }
  const vote = majorityVote(results.map((r) => r.answer))
  const winner = results.find((r) => r.answer === vote.answer)
  return {
    qid: q.id,
    answer: vote.answer,
    correct: isCorrect(q, vote.answer),
    reason: winner?.reason || 'I could not decide.',
    votes: vote.votes,
    inferenceSource: results[0]!.source,
  }
}

/** Cloud stand-in: answer every question in one call (repeat for extra samples). */
async function askStandInBatch(lesson: string, questions: Question[]): Promise<ExamAnswer[]> {
  const n = Math.max(1, rcNumber('standin_samples'))
  const spec = {
    key: 'pip_exam_standin',
    mode: learnerMode('standin'),
    cloudModel: learnerCloudModel(),
    system: persona(),
    schema: pipAnswerBatchSchema,
    mime: 'application/json' as const,
    temperature: 0,
  }
  const runs: { answer: PipAnswer; reason: string }[][] = []
  let source: ExamAnswer['inferenceSource'] = 'IN_CLOUD'
  for (let i = 0; i < n; i++) {
    const r = await runCall('pip_exam', spec, pipExamBatchPrompt(lesson, questions), pipAnswerBatchZod(questions.length))
    runs.push(r.data.answers)
    source = r.source
  }
  return questions.map((q, j) => {
    const answers = runs.map((run) => run[j]!)
    const vote = majorityVote(answers.map((a) => a.answer))
    const winner = answers.find((a) => a.answer === vote.answer)
    return {
      qid: q.id,
      answer: vote.answer,
      correct: isCorrect(q, vote.answer),
      reason: winner?.reason || 'I could not decide.',
      votes: vote.votes,
      inferenceSource: source,
    }
  })
}

/** Run the whole exam, reporting each answer as it lands. */
export async function runExam(
  lesson: string,
  questions: Question[],
  learner: Learner,
  onAnswer: (a: ExamAnswer, index: number) => void,
): Promise<ExamAnswer[]> {
  if (learner === 'standin') {
    return traced('pip_exam_standin', async () => {
      const all = await askStandInBatch(lesson, questions)
      // Reveal one at a time so the exam reads the same as on device.
      for (let i = 0; i < all.length; i++) {
        onAnswer(all[i]!, i)
        await sleep(350)
      }
      return all
    })
  }
  return traced('pip_exam_on_device', async () => {
    const out: ExamAnswer[] = []
    for (let i = 0; i < questions.length; i++) {
      const a = await askPip(lesson, questions[i]!, learner)
      out.push(a)
      onAnswer(a, i)
    }
    return out
  })
}
