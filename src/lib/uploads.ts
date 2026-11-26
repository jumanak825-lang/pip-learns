// Opt-in uploads: a copy of a notes photo kept in the learner's account. Cloud Storage needs the
// Blaze plan for new projects, so the photo is stored as a small JPEG inside a Firestore document
// (uploads/{id}, owner only, under 1 MB). Works offline through Firestore's local cache.
import { addDoc, collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, where } from 'firebase/firestore'
import { fb, isConfigured, track } from '../firebase'

/** Base64 characters, kept well under Firestore's 1 MiB document limit. */
export const MAX_UPLOAD_CHARS = 700_000

export interface Upload {
  id: string
  topic: string
  data: string
  width: number
  height: number
}

/** Re-encode smaller until the base64 fits (long side and quality step down). */
export async function shrinkJpeg(base64: string, maxChars = MAX_UPLOAD_CHARS): Promise<{ data: string; width: number; height: number }> {
  const img = new Image()
  img.src = `data:image/jpeg;base64,${base64}`
  await img.decode()
  let side = Math.max(img.naturalWidth, img.naturalHeight)
  let quality = 0.8
  for (let i = 0; i < 6; i++) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
    const width = Math.round(img.naturalWidth * scale)
    const height = Math.round(img.naturalHeight * scale)
    const c = document.createElement('canvas')
    c.width = width
    c.height = height
    c.getContext('2d')!.drawImage(img, 0, 0, width, height)
    const data = c.toDataURL('image/jpeg', quality).split(',')[1] ?? ''
    if (data.length <= maxChars) return { data, width, height }
    side = Math.round(side * 0.8)
    quality = Math.max(0.5, quality - 0.08)
  }
  throw new Error('That photo is too large to keep.')
}

export async function savePhoto(uid: string, topic: string, base64: string): Promise<string> {
  const small = await shrinkJpeg(base64)
  const ref = await addDoc(collection(fb().db, 'uploads'), {
    uid,
    topic: topic.slice(0, 120),
    kind: 'notes-photo',
    mime: 'image/jpeg',
    ...small,
    createdAt: serverTimestamp(),
  })
  track('upload_saved', { kb: Math.round((small.data.length * 3) / 4 / 1024) })
  return ref.id
}

export async function myPhotos(uid: string, topic: string): Promise<Upload[]> {
  if (!isConfigured) return []
  const snap = await getDocs(query(collection(fb().db, 'uploads'), where('uid', '==', uid), limit(30)))
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<Upload, 'id'>) }))
    .filter((u) => u.topic === topic.slice(0, 120))
}

export async function deletePhoto(id: string): Promise<void> {
  await deleteDoc(doc(fb().db, 'uploads', id))
}
