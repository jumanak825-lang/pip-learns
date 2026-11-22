// Pip's exam: ONLY_ON_DEVICE (or the cloud stand-in for the whole session).
// N samples per question, majority vote. Scoring always comes from one model.
import { runCall } from './client'
import { persona, pipAnswerSchema, pipAnswerZod, pipExamPrompt } from './prompts'
import { isCorrect, majorityVote, type ExamAnswer, type PipAnswer, type Question } from './scoring'
import { learnerCloudModel, learnerMode, type Learner } from './learner'
import { rcNumber } from '../config/remote'
import { traced } from '../firebase'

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
  for (let i = 0; i < samplesN; i++) {
    try {
      const r = await runCall('pip_exam', spec, pipExamPrompt(lesson, q), pipAnswerZod)
      results.push({ answer: r.data.answer, reason: r.data.reason, source: r.source })
    } catch {
      results.push({ answer: 'unsure', reason: 'I got mixed up on this one.', source: 'UNKNOWN' })
    }
  }
  const vote = majorityVote(results.map((r) => r.answer))
  const winner = results.find((r) => r.answer === vote.answer)
  return {
    qid: q.id,
    answer: vote.answer,
    correct: isCorrect(q, vote.answer),
    reason: winner?.reason || 'I could not decide.',
    votes: vote.votes,
    inferenceSource: results.find((r) => r.source !== 'UNKNOWN')?.source ?? 'UNKNOWN',
  }
}

/** Run the whole exam, one question at a time, reporting each answer as it lands. */
export async function runExam(
  lesson: string,
  questions: Question[],
  learner: Learner,
  onAnswer: (a: ExamAnswer, index: number) => void,
): Promise<ExamAnswer[]> {
  return traced(learner === 'device' ? 'pip_exam_on_device' : 'pip_exam_standin', async () => {
    const out: ExamAnswer[] = []
    for (let i = 0; i < questions.length; i++) {
      const a = await askPip(lesson, questions[i]!, learner)
      out.push(a)
      onAnswer(a, i)
    }
    return out
  })
}
