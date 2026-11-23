// Weekly teacher report written by the Genkit function (Cloud Functions, needs Blaze).
// Shows the latest report for a class pack and a "write it now" button.
import { useCallback, useEffect, useState } from 'react'
import { collection, getDocs, query, where } from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { FileText, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { fb } from '@/firebase'
import { Button } from './ui/button'
import { Eyebrow } from './ui/card'

interface ReportDoc {
  packId: string
  week: string
  summary: string
  nextStep: string
}

export function ClassReport({ uid, packId }: { uid: string; packId: string }) {
  const [report, setReport] = useState<ReportDoc | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const snap = await getDocs(query(collection(fb().db, 'reports'), where('ownerUid', '==', uid)))
      const mine = snap.docs.map((d) => d.data() as ReportDoc).filter((r) => r.packId === packId)
      mine.sort((a, b) => b.week.localeCompare(a.week))
      setReport(mine[0] ?? null)
    } catch {
      setReport(null)
    }
  }, [uid, packId])

  useEffect(() => {
    void load()
  }, [load])

  async function writeNow() {
    setBusy(true)
    try {
      await httpsCallable(getFunctions(fb().app, 'us-central1'), 'teacherReportNow')({})
      await load()
    } catch (e) {
      console.warn('[pip] report failed', String(e))
      toast.error('Could not write the report right now.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-8 rounded-xl border border-line p-5">
      <div className="flex items-center justify-between gap-3">
        <Eyebrow className="flex items-center gap-2">
          <FileText className="size-3.5" /> Weekly report {report ? `· ${report.week}` : ''}
        </Eyebrow>
        <Button size="sm" variant="ghost" onClick={() => void writeNow()} disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Write it now
        </Button>
      </div>
      {report ? (
        <>
          <p className="mt-3 text-ink">{report.summary}</p>
          <p className="mt-2 text-sm text-ink-2">
            <span className="font-medium text-ink">Next lesson: </span>
            {report.nextStep}
          </p>
        </>
      ) : (
        <p className="mt-3 text-sm text-ink-3">A short report arrives every Monday once your class has taken exams.</p>
      )}
    </div>
  )
}
