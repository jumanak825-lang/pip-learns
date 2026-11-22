// Screen 1: Welcome and setup. Anonymous sign-in, Nano status, download from a click.
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { ArrowRight, Cloud, Cpu, Download, Loader2, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { Pip } from '@/components/Pip'
import { Button } from '@/components/ui/button'
import { Card, Eyebrow } from '@/components/ui/card'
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

  return (
    <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <Eyebrow>Learn by teaching</Eyebrow>
        <h1 className="mt-3 font-display text-5xl leading-[1.02] tracking-tight text-balance sm:text-6xl lg:text-[4.25rem]">
          Every AI tutor teaches you.
          <br />
          <span className="italic text-accent">Pip learns from you.</span>
        </h1>
        <p className="mt-5 max-w-lg text-lg text-ink-2">
          Pip is a small AI student that lives in your browser. Teach Pip a topic. If Pip fails the exam, your
          explanation had a gap. Fix the lesson and teach again until Pip passes.
        </p>

        <ol className="mt-8 grid max-w-lg gap-3 text-sm sm:grid-cols-3">
          {['Pick a topic Pip knows nothing about', 'Write a lesson in your own words', 'Pip takes the exam. You fix the gaps.'].map(
            (t, i) => (
              <li key={t} className="rounded-xl border border-cloud/20 bg-sky p-3">
                <span className="font-display text-2xl text-accent">{i + 1}</span>
                <p className="mt-1 text-ink-2">{t}</p>
              </li>
            ),
          )}
        </ol>
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="relative">
          <div className="absolute -inset-6 -z-10 rounded-full bg-sky blur-2xl" />
          <div className="dotgrid absolute -inset-10 -z-10 rounded-full opacity-70 [mask-image:radial-gradient(circle,black,transparent_70%)]" />
          <Pip mood={awake ? 'happy' : s.nano === 'checking' ? 'thinking' : 'sleepy'} size={200} />
        </div>

        <Card className="w-full max-w-md p-5">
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
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="text-xs text-ink-3">
          No sign up. You get a private anonymous account.
        </motion.p>
      </div>
    </div>
  )
}
