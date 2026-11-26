// App session state. Small reducer + context; no extra library needed.
import { createContext, useContext, useEffect, useReducer, type Dispatch, type ReactNode } from 'react'
import type { Learner } from './ai/learner'
import type { NanoStatus } from './ai/nano'
import type { ExamAnswer, Question } from './ai/scoring'
import type { TutorMarks } from './ai/tutorTools'
import { previewState } from './dev/preview'

export type Screen = 'welcome' | 'topic' | 'teach' | 'exam' | 'feedback' | 'teacher' | 'live' | 'hall'

export interface Attempt {
  n: number
  score: number
  total: number
  answers: ExamAnswer[]
  lesson: string
  hint: { gap: string; question: string } | null
  /** lesson lines the tutor marked and practice it added (function calling); undefined = not asked */
  marks?: TutorMarks | null
}

export interface State {
  screen: Screen
  uid: string | null
  nano: NanoStatus | 'checking'
  learner: Learner | null
  packId: string | null
  topic: string
  classCode: string | null
  exam: Question[]
  /** how many exam questions Pip got wrong in the pre-test (probe) */
  pretestWrong: number
  lesson: string
  attempts: Attempt[]
  /** class code of the Live Teach-off this session is in (student) or hosting (teacher) */
  live: string | null
}

const initial: State = {
  screen: 'welcome',
  uid: null,
  nano: 'checking',
  learner: null,
  packId: null,
  topic: '',
  classCode: null,
  exam: [],
  pretestWrong: 0,
  lesson: '',
  attempts: [],
  live: null,
}

export type Action =
  | { type: 'go'; screen: Screen }
  | { type: 'uid'; uid: string }
  | { type: 'nano'; nano: State['nano'] }
  | { type: 'learner'; learner: Learner }
  | { type: 'pack'; packId: string; topic: string; classCode: string | null; exam: Question[]; pretestWrong: number }
  | { type: 'lesson'; lesson: string }
  | { type: 'attempt'; attempt: Attempt }
  | { type: 'hint'; n: number; hint: Attempt['hint'] }
  | { type: 'marks'; n: number; marks: TutorMarks | null }
  | { type: 'reset-topic' }
  | { type: 'live'; code: string | null }

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case 'go':
      return { ...s, screen: a.screen }
    case 'uid':
      return { ...s, uid: a.uid }
    case 'nano':
      return { ...s, nano: a.nano }
    case 'learner':
      return { ...s, learner: a.learner }
    case 'pack': {
      const saved = loadLesson(a.packId)
      return {
        ...s,
        packId: a.packId,
        topic: a.topic,
        classCode: a.classCode,
        exam: a.exam,
        pretestWrong: a.pretestWrong,
        lesson: saved,
        attempts: [],
      }
    }
    case 'lesson':
      return { ...s, lesson: a.lesson }
    case 'attempt':
      return { ...s, attempts: [...s.attempts, a.attempt] }
    case 'hint':
      return { ...s, attempts: s.attempts.map((t) => (t.n === a.n ? { ...t, hint: a.hint } : t)) }
    case 'marks':
      return { ...s, attempts: s.attempts.map((t) => (t.n === a.n ? { ...t, marks: a.marks } : t)) }
    case 'live':
      return { ...s, live: a.code }
    case 'reset-topic':
      return { ...s, packId: null, topic: '', exam: [], lesson: '', attempts: [], classCode: null, live: null, screen: 'topic' }
  }
}

// Draft lesson is a per-device convenience only; attempts are saved to Firestore.
function loadLesson(packId: string): string {
  try {
    return localStorage.getItem(`pip.lesson.${packId}`) ?? ''
  } catch {
    return ''
  }
}

const Ctx = createContext<{ s: State; d: Dispatch<Action> } | null>(null)

export function StateProvider({ children }: { children: ReactNode }) {
  const [s, d] = useReducer(reducer, initial, (i) => (import.meta.env.DEV ? previewState(i) : i))
  useEffect(() => {
    if (!s.packId) return
    try {
      localStorage.setItem(`pip.lesson.${s.packId}`, s.lesson)
    } catch {
      // storage can be blocked; drafts are optional
    }
  }, [s.packId, s.lesson])
  return <Ctx.Provider value={{ s, d }}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside provider')
  return v
}
