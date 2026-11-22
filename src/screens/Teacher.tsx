// Screen 6: Teacher dashboard. Create a pack, share a class code, see a misconception heatmap.
// Teachers see class totals only, never a student's lesson text.
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Copy, Loader2, Plus, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { Button } from '@/components/ui/button'
import { Card, Eyebrow } from '@/components/ui/card'
import { buildExam } from '@/ai/buildExam'
import { PipAIError } from '@/ai/client'
import { humanTag } from '@/ai/scoring'
import { rcString } from '@/config/remote'
import { getClassStats, myPacks, newClassCode, savePack, type PackDoc } from '@/lib/db'

export function Teacher() {
  const { s, d } = useApp()
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [packs, setPacks] = useState<{ id: string; pack: PackDoc }[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [stats, setStats] = useState<Record<string, number>>({})

  const load = useCallback(async () => {
    if (!s.uid) return
    try {
      const list = (await myPacks(s.uid)).filter((p) => p.pack.classCode)
      setPacks(list)
      setSel((cur) => cur ?? list[0]?.id ?? null)
    } catch (err) {
      console.warn('[pip] could not load classes', String(err))
      toast.error('Could not load your classes.')
    }
  }, [s.uid])

  useEffect(() => {
    void load()
  }, [load])

  const selected = packs.find((p) => p.id === sel)
  useEffect(() => {
    if (!selected?.pack.classCode) return
    getClassStats(selected.pack.classCode, selected.id).then(setStats).catch(() => setStats({}))
  }, [selected])

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!s.uid || topic.trim().length < 3) return
    setBusy(true)
    try {
      const qs = await buildExam(topic.trim())
      const id = `${s.uid}-${Date.now().toString(36)}`
      const code = newClassCode()
      await savePack(id, { topic: topic.trim(), ownerUid: s.uid, classCode: code, questions: qs, cloudModel: rcString('cloud_model_exam') })
      toast.success(`Class ready. Code ${code}`)
      setTopic('')
      setSel(id)
      await load()
    } catch (err) {
      toast.error(err instanceof PipAIError ? err.friendly : 'Could not create the pack.')
    } finally {
      setBusy(false)
    }
  }

  const entries = Object.entries(stats).filter(([k]) => k !== 'other').sort((a, b) => b[1] - a[1])
  const max = Math.max(1, ...entries.map(([, v]) => v))

  return (
    <div>
      <button onClick={() => d({ type: 'go', screen: 'topic' })} className="mb-4 inline-flex items-center gap-1 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft className="size-3.5" /> Back
      </button>
      <Eyebrow>For teachers</Eyebrow>
      <h1 className="mt-2 font-display text-4xl tracking-tight">Your classes</h1>
      <p className="mt-2 max-w-xl text-ink-2">
        Create a pack, share the code, and see which misconceptions show up most in your students' lessons.
      </p>

      <div className="mt-8 grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <Card className="p-5">
            <form onSubmit={create} className="flex flex-col gap-2">
              <label className="text-sm font-medium" htmlFor="ttopic">
                New class pack
              </label>
              <input
                id="ttopic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Plate tectonics"
                className="h-10 rounded-lg border border-line bg-paper-2/50 px-3 text-sm outline-none placeholder:text-ink-3 focus:border-ink"
              />
              <Button type="submit" disabled={busy || topic.trim().length < 3 || !s.uid}>
                {busy ? <Loader2 className="animate-spin" /> : <Plus />} Create
              </Button>
            </form>
          </Card>
          <ul className="space-y-2">
            {packs.map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => setSel(p.id)}
                  className={`w-full rounded-xl border px-4 py-3 text-left transition ${sel === p.id ? 'border-ink bg-paper' : 'border-line hover:bg-paper-2'}`}
                >
                  <p className="font-medium">{p.pack.topic}</p>
                  <p className="font-mono text-xs tracking-widest text-ink-3">{p.pack.classCode}</p>
                </button>
              </li>
            ))}
            {packs.length === 0 && <li className="text-sm text-ink-3">No classes yet.</li>}
          </ul>
        </div>

        <Card className="p-6">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Eyebrow>Class code</Eyebrow>
                  <p className="mt-1 font-mono text-4xl tracking-[0.2em]">{selected.pack.classCode}</p>
                  <p className="mt-1 text-sm text-ink-2">{selected.pack.topic}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void navigator.clipboard.writeText(selected.pack.classCode ?? '')
                      toast.success('Code copied')
                    }}
                  >
                    <Copy /> Copy
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => selected.pack.classCode && getClassStats(selected.pack.classCode, selected.id).then(setStats)}
                  >
                    <RefreshCw /> Refresh
                  </Button>
                </div>
              </div>

              <Eyebrow className="mt-8 mb-3">Misconception heatmap</Eyebrow>
              {entries.length === 0 ? (
                <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-ink-3">
                  No exams yet. Share the code with your class.
                </p>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {entries.map(([tag, n]) => (
                    <li
                      key={tag}
                      className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm"
                      style={{ background: `color-mix(in oklab, var(--accent) ${Math.round((n / max) * 70) + 6}%, var(--paper))` }}
                    >
                      <span className={n / max > 0.55 ? 'text-accent-ink' : ''}>
                        {tag === 'not-covered' ? 'Left out of the lesson' : humanTag(tag)}
                      </span>
                      <span className={`font-mono tabular-nums ${n / max > 0.55 ? 'text-accent-ink' : 'text-ink-2'}`}>{n}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-3">Create a class pack to get a code.</p>
          )}
        </Card>
      </div>
    </div>
  )
}
