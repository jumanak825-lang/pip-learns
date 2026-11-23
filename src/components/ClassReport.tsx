// Class report on the teacher dashboard, written by Firebase AI Logic (cloud) from class totals.
// When Cloud Functions are deployed (Blaze), a weekly copy is also emailed by the Genkit function.
import { useEffect, useState } from 'react'
import { FileText, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { classReport, type ClassReport as Report } from '@/ai/classReport'
import { PipAIError } from '@/ai/client'
import type { Source } from '@/lib/telemetry'
import { track } from '@/firebase'
import { Button } from './ui/button'
import { Eyebrow } from './ui/card'
import { SourceBadge } from './SourceBadge'

// Per-device cache so reopening the dashboard does not spend a cloud call.
const key = (packId: string, total: number) => `pip.report.${packId}.${total}`

export function ClassReport({ topic, packId, stats }: { topic: string; packId: string; stats: Record<string, number> }) {
  const total = Object.values(stats).reduce((n, v) => n + (typeof v === 'number' ? v : 0), 0)
  const [report, setReport] = useState<{ r: Report; source: Source | null } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    try {
      const hit = localStorage.getItem(key(packId, total))
      setReport(hit ? { r: JSON.parse(hit) as Report, source: null } : null)
    } catch {
      setReport(null)
    }
  }, [packId, total])

  async function write() {
    setBusy(true)
    try {
      const res = await classReport(topic, stats)
      setReport({ r: res.data, source: res.source })
      track('class_report', { pack: packId, source: res.source })
      try {
        localStorage.setItem(key(packId, total), JSON.stringify(res.data))
      } catch {
        // optional cache
      }
    } catch (e) {
      toast.error(e instanceof PipAIError ? e.friendly : 'Could not write the report right now.')
    } finally {
      setBusy(false)
    }
  }

  if (total === 0) return null
  return (
    <div className="mt-8 rounded-xl border border-line p-5">
      <div className="flex items-center justify-between gap-3">
        <Eyebrow className="flex items-center gap-2">
          <FileText className="size-3.5" /> Class report
        </Eyebrow>
        <div className="flex items-center gap-2">
          {report?.source && <SourceBadge source={report.source} />}
          <Button size="sm" variant={report ? 'ghost' : 'primary'} onClick={() => void write()} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : report ? <RefreshCw /> : <FileText />}
            {report ? 'Update' : 'Write report'}
          </Button>
        </div>
      </div>
      {report ? (
        <>
          <p className="mt-3 text-ink">{report.r.summary}</p>
          <p className="mt-2 text-sm text-ink-2">
            <span className="font-medium text-ink">Next lesson: </span>
            {report.r.nextStep}
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-ink-3">Turn the heatmap into a short summary and an idea for your next lesson.</p>
      )}
    </div>
  )
}
