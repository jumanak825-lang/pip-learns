// Screen 6: Teacher dashboard. Create a pack, share a class code, see a misconception heatmap.
// Teachers see class totals only, never a student's lesson text.
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Copy, ExternalLink, FileText, Link2, Loader2, Plus, Radio, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { useApp } from '@/state'
import { Button } from '@/components/ui/button'
import { Card, Eyebrow } from '@/components/ui/card'
import { buildExam } from '@/ai/buildExam'
import { PipAIError } from '@/ai/client'
import { humanTag } from '@/ai/scoring'
import { rcBool, rcString } from '@/config/remote'
import { buildPackFromSource, isHttpUrl, readPdf, type PdfInput } from '@/ai/syllabus'
import { SearchSuggestions } from '@/components/SearchSuggestions'
import { getClassStats, myPacks, newClassCode, savePack, type PackDoc } from '@/lib/db'
import { startTeachoff } from '@/lib/live'
import { ClassReport } from '@/components/ClassReport'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { callServer, serverStatus } from '@/lib/server'
import { SimilarExplanations } from '@/components/SimilarExplanations'
import { fb, track } from '@/firebase'

export function Teacher() {
  const { s, d } = useApp()
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [packs, setPacks] = useState<{ id: string; pack: PackDoc }[]>([])
  const [sel, setSel] = useState<string | null>(null)
  const [stats, setStats] = useState<Record<string, number>>({})
  const [link, setLink] = useState('')
  const [pdf, setPdf] = useState<PdfInput | null>(null)
  // Google Search suggestions from the last grounded build; Google requires showing them.
  const [search, setSearch] = useState<{ packId: string; html: string } | null>(null)
  const linkOk = !link.trim() || isHttpUrl(link)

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

  // Mark this user as a teacher (custom claim): Cloud Functions on Blaze, or Pip's server on the free plan.
  useEffect(() => {
    if (!s.uid) return
    if (rcBool('functions_enabled')) {
      void httpsCallable(getFunctions(fb().app, 'us-central1'), 'setRole')({ role: 'teacher' }).catch((e) =>
        console.warn('[pip] setRole failed', String(e)),
      )
      return
    }
    void serverStatus().then((st) => {
      if (st.admin) void callServer('/api/role', { role: 'teacher' }).catch((e) => console.warn('[pip] setRole failed', String(e)))
    })
  }, [s.uid])

  const selected = packs.find((p) => p.id === sel)
  useEffect(() => {
    if (!selected?.pack.classCode) return
    getClassStats(selected.pack.classCode, selected.id).then(setStats).catch(() => setStats({}))
  }, [selected])

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!s.uid || topic.trim().length < 3 || !linkOk) return
    setBusy(true)
    try {
      const url = link.trim() || undefined
      const fromSource = url || pdf ? await buildPackFromSource(topic.trim(), { url, pdf: pdf ?? undefined }) : null
      const qs = fromSource ? fromSource.questions : await buildExam(topic.trim())
      const id = `${s.uid}-${Date.now().toString(36)}`
      const code = newClassCode()
      await savePack(id, {
        topic: topic.trim(),
        ownerUid: s.uid,
        classCode: code,
        questions: qs,
        cloudModel: rcString('cloud_model_exam'),
        ...(fromSource?.sources.length ? { sources: fromSource.sources } : {}),
      })
      toast.success(`Class ready. Code ${code}`)
      setSearch(fromSource?.searchHtml ? { packId: id, html: fromSource.searchHtml } : null)
      setTopic('')
      setLink('')
      setPdf(null)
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
              {rcBool('syllabus_link') && (
                <div className="relative">
                  <Link2 className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-ink-3" />
                  <input
                    aria-label="Syllabus link (optional)"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    placeholder="Syllabus link (optional)"
                    inputMode="url"
                    className={`h-10 w-full rounded-lg border bg-paper-2/50 pr-3 pl-8 text-sm outline-none placeholder:text-ink-3 focus:border-ink ${linkOk ? 'border-line' : 'border-bad'}`}
                  />
                </div>
              )}
              {rcBool('pdf_packs') &&
                (pdf ? (
                  <span className="flex items-center gap-2 rounded-lg border border-line bg-paper-2/50 px-3 py-2 text-sm">
                    <FileText className="size-3.5 shrink-0 text-ink-3" />
                    <span className="min-w-0 flex-1 truncate">{pdf.name}</span>
                    <button type="button" onClick={() => setPdf(null)} aria-label="Remove PDF" className="text-ink-3 hover:text-ink">
                      <X className="size-3.5" />
                    </button>
                  </span>
                ) : (
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-line px-3 py-2 text-sm text-ink-3 hover:border-ink hover:text-ink">
                    <FileText className="size-3.5" /> Add a PDF (optional)
                    <input
                      type="file"
                      accept="application/pdf"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        e.target.value = ''
                        if (f) readPdf(f).then(setPdf, (err: Error) => toast.error(err.message))
                      }}
                    />
                  </label>
                ))}
              <Button type="submit" disabled={busy || topic.trim().length < 3 || !s.uid || !linkOk}>
                {busy ? <Loader2 className="animate-spin" /> : <Plus />} Create
              </Button>
              {busy && (link.trim() || pdf) && <p className="text-xs text-ink-3">Reading your source and writing questions…</p>}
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
                  {rcBool('live_teachoff') && (
                    <Button
                      size="sm"
                      onClick={async () => {
                        const code = selected.pack.classCode
                        if (!code || !s.uid) return
                        try {
                          await startTeachoff(code, { hostUid: s.uid, topic: selected.pack.topic, packId: selected.id })
                          track('teachoff_start', { pack: selected.id })
                          d({ type: 'live', code })
                          d({ type: 'go', screen: 'live' })
                        } catch (err) {
                          console.warn('[pip] could not start live round', String(err))
                          toast.error('Could not start a live round. Is the Realtime Database set up?')
                        }
                      }}
                    >
                      <Radio /> Start Live Teach-off
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => selected.pack.classCode && getClassStats(selected.pack.classCode, selected.id).then(setStats)}
                  >
                    <RefreshCw /> Refresh
                  </Button>
                </div>
              </div>

              {selected.pack.sources && selected.pack.sources.length > 0 && (
                <div className="mt-6">
                  <Eyebrow className="mb-2">Built from</Eyebrow>
                  <ul className="flex flex-wrap gap-2">
                    {selected.pack.sources.map((src) => (
                      <li key={src.uri}>
                        <a
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex max-w-64 items-center gap-1.5 rounded-full border border-cloud/30 bg-sky px-3 py-1 text-xs text-ink-2 hover:text-ink"
                        >
                          <ExternalLink className="size-3 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {search?.packId === selected.id && <SearchSuggestions html={search.html} className="mt-3" />}

              {rcBool('class_report') && <ClassReport topic={selected.pack.topic} packId={selected.id} stats={stats} />}

              {rcBool('similar_lessons') && <SimilarExplanations packId={selected.id} total={Object.values(stats).reduce((a, b) => a + b, 0)} />}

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
