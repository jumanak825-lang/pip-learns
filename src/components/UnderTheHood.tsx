// "Under the hood" drawer: on-device vs cloud counts, cloud calls avoided, latency per source.
import * as Dialog from '@radix-ui/react-dialog'
import { Cloud, Cpu, Wrench, X } from 'lucide-react'
import { motion } from 'motion/react'
import { summarize, useCalls, type Stage } from '@/lib/telemetry'
import { useErrors } from '@/lib/errorLog'
import { Eyebrow } from './ui/card'
import { SourceBadge } from './SourceBadge'
import { useApp } from '@/state'

const STAGE_LABEL: Record<Stage, { label: string; mode: string }> = {
  build_exam: { label: 'Build exam', mode: 'ONLY_IN_CLOUD' },
  probe: { label: 'Ignorance probe', mode: 'ONLY_ON_DEVICE' },
  pip_exam: { label: "Pip's exam", mode: 'ONLY_ON_DEVICE' },
  raise_hand: { label: 'Raise hand', mode: 'PREFER_ON_DEVICE' },
  hint: { label: 'Tutor hint', mode: 'PREFER_IN_CLOUD' },
  tutor_tools: { label: 'Tutor marks lines (function calling)', mode: 'ONLY_IN_CLOUD' },
  verify_keys: { label: 'Check number answers (code execution)', mode: 'ONLY_IN_CLOUD' },
  syllabus: { label: 'Pack from link or PDF (URL context, Wikipedia facts)', mode: 'ONLY_IN_CLOUD' },
  tts: { label: 'Pip speaks (Gemini TTS)', mode: 'ONLY_IN_CLOUD' },
  photo_notes: { label: 'Read a photo of notes', mode: 'PREFER_ON_DEVICE' },
  pip_head: { label: "Inside Pip's head", mode: 'PREFER_ON_DEVICE' },
  moderation: { label: 'Hall of lessons check', mode: 'ONLY_IN_CLOUD' },
  viva: { label: "Professor's viva", mode: 'ONLY_IN_CLOUD' },
  class_report: { label: 'Class report for teachers', mode: 'ONLY_IN_CLOUD' },
  pip_sketch: { label: "Pip's sketch", mode: 'PREFER_IN_CLOUD' },
}

// Extra (P2) stages only show once they have run, so the core table stays short.
const CORE: Stage[] = ['build_exam', 'probe', 'pip_exam', 'raise_hand', 'hint']

export function UnderTheHood() {
  const calls = useCalls()
  const errors = useErrors()
  // Without Nano the whole session runs on the cloud stand-in, so show the mode it really used.
  const standIn = useApp().s.learner === 'standin'
  const s = summarize(calls)
  const total = s.device + s.cloud
  const devicePct = total ? Math.round((s.device / total) * 100) : 0
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-1.5 text-sm whitespace-nowrap text-ink-2 transition hover:text-ink hover:shadow-[var(--shadow-card)]">
          <Wrench className="size-3.5" />
          Under the hood
          {total > 0 && <span className="rounded-full bg-paper-2 px-1.5 font-mono text-[11px] tabular-nums">{total}</span>}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/20 backdrop-blur-[2px] data-[state=open]:animate-in" />
        <Dialog.Content asChild>
          <motion.aside
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col gap-6 overflow-y-auto border-l border-line bg-paper p-6"
          >
            <div className="flex items-start justify-between">
              <div>
                <Eyebrow>Hybrid inference</Eyebrow>
                <Dialog.Title className="font-display text-2xl">Under the hood</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-ink-2">
                  Every AI call in this session, by where it ran.
                </Dialog.Description>
              </div>
              <Dialog.Close className="rounded-full p-1.5 text-ink-3 hover:bg-paper-2 hover:text-ink" aria-label="Close">
                <X className="size-4" />
              </Dialog.Close>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Stat icon={<Cpu className="size-4 text-device" />} label="On-device" value={s.device} sub={`${s.avgDevice} ms avg`} />
              <Stat icon={<Cloud className="size-4 text-cloud" />} label="Cloud" value={s.cloud} sub={`${s.avgCloud} ms avg`} />
            </div>

            <div>
              <div className="mb-2 flex justify-between text-sm">
                <span className="text-ink-2">Ran on this device</span>
                <span className="font-mono tabular-nums">{devicePct}%</span>
              </div>
              <div className="flex h-3 overflow-hidden rounded-full bg-paper-2">
                <motion.div className="bg-device" animate={{ width: `${devicePct}%` }} />
                <motion.div className="bg-cloud" animate={{ width: `${total ? 100 - devicePct : 0}%` }} />
              </div>
              <p className="mt-3 text-sm text-ink-2">
                <span className="font-display text-xl text-ink">{s.avoided}</span> cloud calls avoided. Those
                ran free, private and offline-ready on Gemini Nano.
              </p>
            </div>

            <div>
              <Eyebrow className="mb-2">By job</Eyebrow>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-ink-3">
                    <th className="py-1 font-normal">Job</th>
                    <th className="py-1 font-normal">Mode</th>
                    <th className="py-1 text-right font-normal">Device</th>
                    <th className="py-1 text-right font-normal">Cloud</th>
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(STAGE_LABEL) as Stage[])
                    .filter((k) => CORE.includes(k) || s.byStage[k].device + s.byStage[k].cloud > 0)
                    .map((k) => (
                    <tr key={k} className="border-t border-line">
                      <td className="py-2">{STAGE_LABEL[k].label}</td>
                      <td className="py-2 font-mono text-[10px] text-ink-3">
                        {standIn && (k === 'probe' || k === 'pip_exam') ? 'ONLY_IN_CLOUD (stand-in)' : STAGE_LABEL[k].mode}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">{s.byStage[k].device}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{s.byStage[k].cloud}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <Eyebrow className="mb-2">Latest calls</Eyebrow>
              <ul className="space-y-1">
                {calls.slice(-8).reverse().map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate text-ink-2">{STAGE_LABEL[c.stage].label}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-[11px] tabular-nums text-ink-3">{c.ms} ms</span>
                      {c.ok ? <SourceBadge source={c.source} /> : <span className="font-mono text-[11px] text-bad">failed</span>}
                    </span>
                  </li>
                ))}
                {calls.length === 0 && <li className="text-sm text-ink-3">No calls yet.</li>}
              </ul>
            </div>

            <div>
              <Eyebrow className="mb-2">Errors this session</Eyebrow>
              <ul className="space-y-1">
                {errors.slice(-5).reverse().map((e) => (
                  <li key={e.id} className="text-sm">
                    <span className="font-mono text-[11px] text-bad">{e.where}</span>{' '}
                    <span className="text-ink-2">{e.message}</span>
                  </li>
                ))}
                {errors.length === 0 && <li className="text-sm text-ink-3">None. Errors are logged to Analytics and Firestore.</li>}
              </ul>
            </div>
          </motion.aside>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: number; sub: string }) {
  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex items-center gap-2 text-sm text-ink-2">
        {icon}
        {label}
      </div>
      <div className="mt-1 font-display text-4xl tabular-nums">{value}</div>
      <div className="font-mono text-[11px] text-ink-3">{sub}</div>
    </div>
  )
}
