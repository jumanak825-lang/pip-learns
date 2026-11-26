// Notes photos the learner chose to keep for this topic (opt-in, owner only).
import { useEffect, useState } from 'react'
import { ImageIcon, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { deletePhoto, myPhotos, type Upload } from '@/lib/uploads'

export function SavedPhotos({ uid, topic, version }: { uid: string; topic: string; version: number }) {
  const [photos, setPhotos] = useState<Upload[]>([])
  const [open, setOpen] = useState<Upload | null>(null)

  useEffect(() => {
    let live = true
    myPhotos(uid, topic).then((p) => live && setPhotos(p), () => undefined)
    return () => {
      live = false
    }
  }, [uid, topic, version])

  if (photos.length === 0) return null
  return (
    <div className="mt-4">
      <p className="flex items-center gap-1.5 text-xs text-ink-3">
        <ImageIcon className="size-3.5" /> Your saved notes
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {photos.map((p) => (
          <li key={p.id} className="group relative">
            <button onClick={() => setOpen(p)} className="block overflow-hidden rounded-lg border border-line" aria-label="Open saved photo">
              <img src={`data:image/jpeg;base64,${p.data}`} alt="Saved notes" className="h-16 w-16 object-cover" />
            </button>
            <button
              onClick={async () => {
                await deletePhoto(p.id).then(
                  () => setPhotos((all) => all.filter((x) => x.id !== p.id)),
                  () => toast.error('Could not delete that photo.'),
                )
              }}
              className="absolute -top-1.5 -right-1.5 hidden rounded-full bg-paper p-1 text-ink-3 shadow group-hover:block hover:text-bad"
              aria-label="Delete saved photo"
            >
              <Trash2 className="size-3" />
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4" onClick={() => setOpen(null)}>
          <img src={`data:image/jpeg;base64,${open.data}`} alt="Saved notes" className="max-h-full max-w-full rounded-xl" />
          <button className="absolute top-4 right-4 rounded-full bg-paper p-2" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  )
}
