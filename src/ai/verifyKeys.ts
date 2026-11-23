// Verify numeric answer keys: ONLY_IN_CLOUD with the code execution tool.
// After an exam is built, questions that involve numbers are re-solved by running Python in the
// cloud. A question whose computed answer does not match its key is dropped, so Pip is never
// marked wrong against a bad key. Feature flag: `verify_numeric_keys`.
import { z } from 'zod'
import { InferenceMode, lastJson, runModel } from './client'
import { formatQuestion } from './prompts'
import { CHOICES, type Question } from './scoring'
import { rcString } from '../config/remote'

const digits = /\d/

/** A question is "numeric" when its stem and at least two options contain numbers. */
export function isNumeric(q: Pick<Question, 'stem' | 'options'>): boolean {
  return digits.test(q.stem) && q.options.filter((o) => digits.test(o)).length >= 2
}

const checksZod = z.object({
  checks: z.array(z.object({ n: z.number().int(), answer: z.enum([...CHOICES, 'none']) })),
})

export interface KeyCheck<Q> {
  kept: Q[]
  dropped: Q[]
  checked: number
  /** how many code blocks the model ran */
  ranCode: number
}

export async function verifyNumericKeys<Q extends Omit<Question, 'id'>>(questions: Q[]): Promise<KeyCheck<Q>> {
  const numeric = questions.map((q, i) => ({ q, i })).filter(({ q }) => isNumeric(q))
  if (numeric.length === 0) return { kept: questions, dropped: [], checked: 0, ranCode: 0 }
  const list = numeric.map(({ q }, k) => `${k + 1}. ${formatQuestion(q)}`).join('\n\n')
  try {
    const { data } = await runModel(
      'verify_keys',
      {
        key: 'verify_keys',
        mode: InferenceMode.ONLY_IN_CLOUD,
        cloudModel: rcString('cloud_model_exam'),
        mime: 'text/plain',
        temperature: 0,
        tools: [{ codeExecution: {} }],
      },
      `Solve each multiple choice question below. For every question that needs a calculation,
write and run Python code to compute the answer. Do not trust mental arithmetic.

${list}

After running the code, end your reply with one JSON object and nothing after it:
{"checks":[{"n":1,"answer":"A"}]}
Use "none" when no option matches the computed answer.`,
      (res) => {
        const parsed = checksZod.parse(lastJson(res.text()))
        const parts = res.candidates?.[0]?.content.parts ?? []
        // Response parts may or may not carry the SDK's `type` tag, so check the field itself too.
        const ranCode = parts.filter((p) => p.type === 'executableCode' || 'executableCode' in p).length
        return { checks: parsed.checks, ranCode }
      },
    )
    const bad = new Set<number>()
    for (const c of data.checks) {
      const hit = numeric[c.n - 1]
      if (hit && c.answer !== CHOICES[hit.q.correct]) bad.add(hit.i)
    }
    return {
      kept: questions.filter((_, i) => !bad.has(i)),
      dropped: questions.filter((_, i) => bad.has(i)),
      checked: numeric.length,
      ranCode: data.ranCode,
    }
  } catch (e) {
    // Verification is a safety net: if it fails, keep the exam as it is.
    console.warn('[pip] could not verify numeric keys', String(e))
    return { kept: questions, dropped: [], checked: 0, ranCode: 0 }
  }
}
