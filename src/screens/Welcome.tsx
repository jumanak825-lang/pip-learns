// Screen 1: Welcome and setup. Anonymous sign-in, Nano status, download from a click.
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Cloud, Cpu, Download, Loader2, Sparkles, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { Pip } from '@/components/Pip'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Scribble, Sticker } from '@/components/ui/sticker'
import { Progress } from '@/components/ui/progress'
import { downloadNano, nanoStatus } from '@/ai/nano'
import { STANDIN_LABEL } from '@/ai/learner'
import { ensureSignedIn, isConfigured, track } from '@/firebase'

export function Welcome() {
  const { s, d } = useApp()
  const [progress, setProgress] = useState<number | null>(null)

  useEffect(() => {
    void nanoStatus().then((n) => d({ type: 'nano', nano: n }))
    if (isConfigured) {
      ensureSignedIn()
        .then((u) => d({ type: 'uid', uid: u.uid }))
        .catch(() => toast.error('Could not sign in. Check your connection.'))
    }
  }, [d])

  const awake = s.nano === 'available'
  const canDownload = s.nano === 'downloadable' || s.nano === 'downloading'

  async function onDownload() {
    setProgress(0)
    try {
      await downloadNano(setProgress)
      d({ type: 'nano', nano: await nanoStatus() })
      toast.success('Pip is awake on this device.')
    } catch {
      toast.error('Download did not finish. You can still use the cloud stand-in.')
    } finally {
      setProgress(null)
    }
  }

  function start(learner: 'device' | 'standin') {
    d({ type: 'learner', learner })
    track('session_start', { learner })
    d({ type: 'go', screen: 'topic' })
  }

  const card = (
        <Card className="w-full bg-paper/90 p-5 shadow-[var(--shadow-lift)] backdrop-blur">
          {!isConfigured && (
            <div className="mb-4 flex gap-3 rounded-lg bg-bad-soft p-3 text-sm text-bad">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <p>Firebase is not configured. Copy .env.example to .env.local and add your web config.</p>
            </div>
          )}

          <div className="flex items-start gap-3">
            <div className={`rounded-lg p-2 ${awake ? 'bg-good-soft text-device' : 'bg-paper-2 text-ink-2'}`}>
              {awake ? <Cpu className="size-5" /> : <Cloud className="size-5" />}
            </div>
            <div className="flex-1">
              <p className="font-medium">
                {s.nano === 'checking'
                  ? 'Looking for Pip on this device…'
                  : awake
                    ? 'Pip is awake on this device'
                    : canDownload
                      ? 'Pip can live on this device'
                      : 'Pip cannot run on this device'}
              </p>
              <p className="mt-0.5 text-sm text-ink-2">
                {awake
                  ? 'Gemini Nano runs Pip privately in Chrome. Exams cost nothing and work offline.'
                  : canDownload
                    ? 'Download Gemini Nano once (about 2 GB). It stays on your computer.'
                    : s.nano === 'checking'
                      ? ' '
                      : `Use Chrome 139+ on desktop with the Prompt API flag. Or continue with a ${STANDIN_LABEL.toLowerCase()}.`}
              </p>
            </div>
          </div>

          {progress !== null && (
            <div className="mt-4">
              <Progress value={progress * 100} />
              <p className="mt-1 text-right font-mono text-[11px] text-ink-3">{Math.round(progress * 100)}%</p>
            </div>
          )}

          <div className="mt-5 flex flex-col gap-2">
            {awake ? (
              <Button size="lg" onClick={() => start('device')} disabled={!isConfigured}>
                Meet Pip <ArrowRight />
              </Button>
            ) : canDownload ? (
              <Button size="lg" onClick={onDownload} disabled={progress !== null}>
                {progress !== null ? <Loader2 className="animate-spin" /> : <Download />}
                {progress !== null ? 'Waking Pip up…' : 'Download Pip'}
              </Button>
            ) : null}
            {!awake && s.nano !== 'checking' && (
              <Button variant="outline" onClick={() => start('standin')} disabled={!isConfigured}>
                <Cloud /> Continue with cloud stand-in
              </Button>
            )}
          </div>
          {!awake && s.nano !== 'checking' && (
            <p className="mt-3 text-xs text-ink-3">
              A cloud model knows a lot already, so it is a less honest learner. Use on-device Pip for the real test.
            </p>
          )}
        </Card>
  )

  return (
    <div>
      <div className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr]">
        <div>
          <Sticker tone="lime" tilt={-3}>
            <Sparkles className="size-3.5" /> Learn by teaching
          </Sticker>
          <h1 className="mt-5 font-display text-5xl leading-[0.98] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-[4.6rem]">
            Every AI tutor teaches you.{' '}
            <span className="text-accent">Pip learns</span> <span className="mark">from you.</span>
          </h1>
          <p className="mt-6 max-w-lg text-lg text-ink-2">
            Pip is a small AI student that lives in your browser. Teach Pip a topic. If Pip fails the exam, your
            explanation had a gap. Fix the lesson and teach again until Pip passes.
          </p>
          <div className="mt-8 max-w-md">{card}</div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-3 text-xs text-ink-3">
            No sign up. You get a private anonymous account.
          </motion.p>
        </div>

        <div className="relative isolate mx-auto flex min-h-[340px] w-full max-w-[520px] items-center justify-center sm:min-h-[460px]">
          <div className="absolute inset-[8%] -z-10 rounded-full bg-accent-soft blur-2xl" />
          <div className="dotgrid absolute inset-0 -z-10 opacity-70 [mask-image:radial-gradient(circle,black,transparent_68%)]" />
          <Pip mood={awake ? 'happy' : s.nano === 'checking' ? 'thinking' : 'idle'} size={typeof window === 'undefined' ? 360 : Math.min(360, window.innerWidth - 40)} />

          <Sticker tone="green" tilt={-8} delay={0.2} className="absolute top-[8%] left-[2%]">
            <Cpu className="size-3.5" /> On device
          </Sticker>
          <Sticker tone="pink" tilt={7} delay={0.35} className="absolute top-[42%] left-[-2%] hidden sm:inline-flex">
            Hi, I'm Pip!
          </Sticker>
          <Sticker tone="pink" tilt={-5} delay={0.5} className="absolute right-[0%] bottom-[16%]">
            Teach me
          </Sticker>

          <div className="absolute top-[4%] right-[-2%] hidden max-w-[11rem] text-sm sm:block">
            <Scribble kind="curl" className="-ml-14 w-20 text-accent" />
            <p className="text-ink-2">
              <b className="text-accent">Gemini Nano</b> runs Pip inside Chrome. Private and free.
            </p>
          </div>
          <div className="absolute bottom-[2%] left-[2%] hidden max-w-[10rem] text-xs sm:block">
            <p className="text-ink-2">
              Click Pip. <span className="text-pink">Pip likes that.</span>
            </p>
            <Scribble kind="curl" className="ml-16 w-16 rotate-[-20deg] text-pink" delay={0.8} />
          </div>
        </div>
      </div>

      <HowItWorks />
    </div>
  )
}

function HowItWorks() {
  const steps = [
    ['Pick a topic', 'Pip is tested first, so the exam only asks what Pip does not know.'],
    ['Teach in your words', 'Type, speak, or snap your notes. Pip raises a hand when lost.'],
    ['Pip takes the exam', 'Wrong answers point at the gaps in your lesson. Fix and retry.'],
  ]
  return (
    <section className="mt-16 sm:mt-20">
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          How it <span className="text-accent">works</span>
        </h2>
        <span className="font-mono text-[11px] tracking-[0.14em] text-ink-3 uppercase">3 steps, one loop</span>
      </div>
      <ol className="mt-6 grid gap-4 sm:grid-cols-3">
        {steps.map(([title, body], i) => (
          <motion.li
            key={title}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
            whileHover={{ y: -4, rotate: i === 1 ? 0.6 : -0.6 }}
            className="relative overflow-hidden rounded-[var(--radius-card)] border border-line bg-paper p-5 shadow-[var(--shadow-card)]"
          >
            <div className={`absolute -top-8 -right-8 size-24 rounded-full opacity-70 ${['bg-lime', 'bg-pink-soft', 'bg-accent-soft'][i]}`} />
            <div className="relative flex items-center justify-between font-mono text-[11px] tracking-[0.12em] text-ink-3 uppercase">
              <span>Step</span>
              <span>
                No. {String(i + 1).padStart(2, '0')} / 03
              </span>
            </div>
            <p className="relative mt-3 font-display text-6xl leading-none font-extrabold text-accent">{String(i + 1).padStart(2, '0')}</p>
            <p className="relative mt-4 text-lg font-semibold">{title}</p>
            <p className="relative mt-1 text-sm text-ink-2">{body}</p>
          </motion.li>
        ))}
      </ol>
    </section>
  )
}

