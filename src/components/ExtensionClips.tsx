// Clips from the "Pip: add to lesson" Chrome extension (extension/ folder). The extension's bridge
// script posts saved clips to this page; the learner adds them to the lesson with one click.
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Puzzle, X } from 'lucide-react'
import { track } from '@/firebase'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { parseClips, type Clip } from '@/lib/clips'

export function ExtensionClips({ onAdd }: { onAdd: (text: string) => void }) {
  const [clips, setClips] = useState<Clip[]>([])

  useEffect(() => {
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window || ev.origin !== location.origin) return
      const got = parseClips(ev.data)
      if (got) setClips(got)
    }
    window.addEventListener('message', onMsg)
    window.postMessage({ type: 'pip-ext-hello' }, location.origin)
    return () => window.removeEventListener('message', onMsg)
  }, [])

  if (clips.length === 0) return null

  const take = (ids: string[]) => window.postMessage({ type: 'pip-ext-taken', ids }, location.origin)
  const addAll = () => {
    onAdd(clips.map((c) => c.text).join('\n\n'))
    track('extension_clips', { count: clips.length })
    take(clips.map((c) => c.id))
    setClips([])
  }

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <Card className="mt-6 flex flex-wrap items-center gap-3 p-4">
        <Puzzle className="size-4 shrink-0 text-cloud" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">
            {clips.length === 1 ? '1 clip' : `${clips.length} clips`} from the Pip extension
          </p>
          <p className="truncate text-ink-2">{clips.at(-1)!.text}</p>
        </div>
        <Button size="sm" onClick={addAll}>Add to lesson</Button>
        <button
          className="rounded-full p-1.5 text-ink-3 hover:bg-paper-2 hover:text-ink"
          aria-label="Dismiss clips"
          onClick={() => {
            take(clips.map((c) => c.id))
            setClips([])
          }}
        >
          <X className="size-4" />
        </button>
      </Card>
    </motion.div>
  )
}
