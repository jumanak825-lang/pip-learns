// Vector search for teachers: the class's lessons grouped by meaning (embeddings + Firestore
// findNearest on Pip's server). Teachers see group sizes, scores and a short label, never a lesson.
import { useEffect, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { humanTag } from '@/ai/scoring'
import { callServer, serverStatus, ServerError } from '@/lib/server'
import { track } from '@/firebase'
import { Button } from './ui/button'
import { Eyebrow } from './ui/card'

interface Group {
  size: number
  avgScore: number
  topTags: string[]
  label: string
}

export function SimilarExplanations({ packId, total }: { packId: string; total: number }) {
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState<{ groups: Group[]; lessons: number } | null>(null)

  useEffect(() => {
    let live = true
    void serverStatus().then((s) => live && setReady(s.admin && s.gemini))
    return () => {
      live = false
    }
  }, [])
  useEffect(() => setRes(null), [packId])

  if (!ready) return null

  async function run() {
    setBusy(true)
    try {
      const r = await callServer<{ groups: Group[]; lessons: number }>('/api/similar', { packId }, 120_000)
      setRes(r)
      track('similar_groups', { groups: r.groups.length, lessons: r.lessons })
    } catch (e) {
      toast.error(e instanceof ServerError && e.status === 403 ? 'Only the teacher who made this pack can do that.' : 'Could not group the explanations. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Eyebrow>Similar explanations</Eyebrow>
        <Button variant="outline" size="sm" onClick={() => void run()} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} {res ? 'Group again' : 'Group lessons'}
        </Button>
      </div>
      {!res ? (
        <p className="mt-2 text-sm text-ink-2">
          Groups your students&apos; lessons by meaning (vector search) and by the mistakes they led Pip into, so right and wrong explanations never mix. You see a summary of each group, never a student&apos;s lesson.
        </p>
      ) : res.groups.length === 0 ? (
        <p className="mt-2 text-sm text-ink-3">No lessons to group yet{total ? '. New exams are added as students finish them.' : '.'}</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {res.groups.map((g, i) => (
            <li key={i} className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">{g.label}</p>
                <span className="shrink-0 font-mono text-xs text-ink-3">
                  {g.size} {g.size === 1 ? 'lesson' : 'lessons'}, avg {g.avgScore}
                </span>
              </div>
              {g.topTags.length > 0 && <p className="mt-1 text-xs text-ink-3">Common mix-ups: {g.topTags.map(humanTag).join(', ')}</p>}
            </li>
          ))}
          <li className="text-xs text-ink-3">{res.lessons} lessons grouped.</li>
        </ul>
      )}
    </div>
  )
}
