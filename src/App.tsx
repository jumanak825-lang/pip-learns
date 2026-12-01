import { AnimatePresence, motion } from 'motion/react'
import { Toaster } from 'sonner'
import { CooldownNotice } from '@/components/CooldownNotice'
import { GraduationCap } from 'lucide-react'
import { useApp, type Screen } from './state'
import { UnderTheHood } from './components/UnderTheHood'
import { STANDIN_LABEL } from './ai/learner'
import { Welcome } from './screens/Welcome'
import { PickTopic } from './screens/PickTopic'
import { Teach } from './screens/Teach'
import { Exam } from './screens/Exam'
import { Feedback } from './screens/Feedback'
import { Teacher } from './screens/Teacher'
import { Live } from './screens/Live'
import { Hall } from './screens/Hall'
import { LivePresence } from './components/LivePresence'
import { OfflinePill } from './components/OfflinePill'
import { AccountButton } from './components/AccountButton'
import { UpdateBanner } from './components/UpdateBanner'
import { BadgeCelebration, StreakPill } from './components/Badges'
import { loadProgress } from './lib/progressStore'
import { useEffect } from 'react'
import { cn } from './lib/utils'

const STEPS: { key: Screen; label: string }[] = [
  { key: 'topic', label: 'Topic' },
  { key: 'teach', label: 'Teach' },
  { key: 'exam', label: 'Exam' },
  { key: 'feedback', label: 'Review' },
]

export default function App() {
  const { s, d } = useApp()
  const stepIdx = STEPS.findIndex((x) => x.key === s.screen)
  // Streaks and badges follow the signed-in user.
  useEffect(() => {
    if (s.uid) void loadProgress(s.uid)
  }, [s.uid])
  return (
    <div className="flex min-h-screen flex-col">
      <UpdateBanner />
      <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <button
            onClick={() => d({ type: 'go', screen: s.learner ? 'topic' : 'welcome' })}
            className="flex items-center gap-2"
            aria-label="Pip home"
          >
            <Seed />
            <span className="font-display text-xl font-semibold tracking-tight">Pip</span>
          </button>

          {stepIdx >= 0 && (
            <nav aria-label="Progress" className="ml-2 hidden items-center gap-1 md:flex">
              {STEPS.map((st, i) => (
                <div key={st.key} className="flex items-center gap-1">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs font-medium transition',
                      i === stepIdx ? 'bg-ink text-paper' : i < stepIdx ? 'text-ink' : 'text-ink-3',
                    )}
                  >
                    {st.label}
                  </span>
                  {i < STEPS.length - 1 && <span className="h-px w-4 bg-line" />}
                </div>
              ))}
            </nav>
          )}

          <div className="ml-auto flex items-center gap-2">
            <OfflinePill />
            {s.learner && <StreakPill />}
            <LivePresence />
            {s.learner && s.screen !== 'teacher' && s.screen !== 'live' && (
              <button
                onClick={() => d({ type: 'go', screen: 'teacher' })}
                className="hidden items-center gap-1.5 rounded-full px-3 py-1.5 text-sm whitespace-nowrap text-ink-2 hover:bg-paper-2 hover:text-ink sm:inline-flex"
              >
                <GraduationCap className="size-4" /> Teachers
              </button>
            )}
            <UnderTheHood />
            {s.learner && <AccountButton />}
          </div>
        </div>
        {/* Without Nano the whole session runs on the cloud stand-in: always labeled, on every screen. */}
        {s.learner === 'standin' && (
          <div className="border-t border-cloud/20 bg-sky py-1 text-center font-mono text-[11px] text-cloud">
            {STANDIN_LABEL}
          </div>
        )}
      </header>

      <main className="relative mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {/* popLayout, not wait: the next screen mounts at once and starts its work (exam, hint). With "wait" it
            mounted only after the exit animation, and animations pause in a background tab, so switching tabs
            right after "Give Pip the exam" left the exam unstarted until the user came back. */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={s.screen}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {s.screen === 'welcome' && <Welcome />}
            {s.screen === 'topic' && <PickTopic />}
            {s.screen === 'teach' && <Teach />}
            {s.screen === 'exam' && <Exam />}
            {s.screen === 'feedback' && <Feedback />}
            {s.screen === 'teacher' && <Teacher />}
            {s.screen === 'live' && <Live />}
            {s.screen === 'hall' && <Hall />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-t border-line py-6 text-center text-xs text-ink-3">
        Pip learns from you. Built with Firebase AI Logic hybrid inference.
      </footer>
      <BadgeCelebration />
      <CooldownNotice />
      {/* Errors stay long enough to read. */}
      <Toaster position="bottom-center" toastOptions={{ className: 'font-sans', duration: 6000 }} />
    </div>
  )
}

function Seed() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
      <path d="M16 6 C24 6 28 13 28 19 C28 25 23 29 16 29 C9 29 4 25 4 19 C4 13 8 6 16 6 Z" fill="var(--pip)" stroke="var(--ink)" strokeWidth="2" />
      <path d="M16 7 C16 4 17 2 19 1 C22 1 23 3 22 4 C20 5 18 5 16 7" fill="var(--good)" />
      <circle cx="12.5" cy="18" r="1.6" fill="var(--ink)" />
      <circle cx="19.5" cy="18" r="1.6" fill="var(--ink)" />
    </svg>
  )
}
