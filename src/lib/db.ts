// Firestore access. Collections follow CLAUDE.md section 7.
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore'
import { fb, isConfigured } from '../firebase'
import type { ExamAnswer, Question } from '../ai/scoring'

export interface PackDoc {
  topic: string
  ownerUid: string
  classCode: string | null
  questions: Question[]
  cloudModel: string
  /** where a pack built from a link came from (shown to teachers) */
  sources?: { uri: string; title: string }[]
}

const ok = () => isConfigured

export async function savePack(id: string, pack: PackDoc): Promise<void> {
  if (!ok()) return
  // A class code is claimed once (classes/{code}); the rules only accept a class pack from the
  // teacher who owns the code, so nobody can attach their own pack to someone else's class.
  if (pack.classCode) await setDoc(doc(fb().db, 'classes', pack.classCode), { ownerUid: pack.ownerUid, createdAt: serverTimestamp() })
  await setDoc(doc(fb().db, 'packs', id), { ...pack, createdAt: serverTimestamp() })
}

export async function getPackDoc(id: string): Promise<PackDoc | null> {
  if (!ok()) return null
  const s = await getDoc(doc(fb().db, 'packs', id))
  return s.exists() ? (s.data() as PackDoc) : null
}

export async function findPackByClassCode(code: string): Promise<{ id: string; pack: PackDoc } | null> {
  if (!ok()) return null
  const q = query(collection(fb().db, 'packs'), where('classCode', '==', code.toUpperCase()), limit(1))
  const snap = await getDocs(q)
  const d = snap.docs[0]
  return d ? { id: d.id, pack: d.data() as PackDoc } : null
}

export async function getPack(id: string): Promise<PackDoc | null> {
  if (!ok()) return null
  const s = await getDoc(doc(fb().db, 'packs', id))
  return s.exists() ? (s.data() as PackDoc) : null
}

/** A teacher's packs, newest first. Sorted here so the query needs no composite index. */
export async function myPacks(uid: string): Promise<{ id: string; pack: PackDoc }[]> {
  if (!ok()) return []
  const q = query(collection(fb().db, 'packs'), where('ownerUid', '==', uid), limit(50))
  const snap = await getDocs(q)
  const millis = (v: unknown) => (v && typeof (v as Timestamp).toMillis === 'function' ? (v as Timestamp).toMillis() : Date.now())
  return snap.docs
    .map((d) => ({ id: d.id, pack: d.data() as PackDoc, at: millis(d.get('createdAt')) }))
    .sort((a, b) => b.at - a.at)
    .map(({ id, pack }) => ({ id, pack }))
}

export interface ProbeDoc {
  survivingQuestionIds: string[]
  nanoModelVersion: string
}

export async function saveProbe(uid: string, packId: string, p: ProbeDoc): Promise<void> {
  if (!ok()) return
  await setDoc(doc(fb().db, 'probes', `${uid}_${packId}`), { ...p, uid, createdAt: serverTimestamp() })
}

export async function getProbe(uid: string, packId: string): Promise<ProbeDoc | null> {
  if (!ok()) return null
  try {
    const s = await getDoc(doc(fb().db, 'probes', `${uid}_${packId}`))
    return s.exists() ? (s.data() as ProbeDoc) : null
  } catch {
    return null
  }
}

export interface AttemptDoc {
  uid: string
  packId: string
  lesson: string
  score: number
  answers: Pick<ExamAnswer, 'qid' | 'answer' | 'correct' | 'inferenceSource'>[]
  hint: { gap: string; question: string } | null
  /** true: the onAttemptCreated function counts class stats (Remote Config `server_stats`) */
  serverStats?: boolean
}

export async function saveAttempt(a: AttemptDoc): Promise<string | null> {
  if (!ok()) return null
  const ref = await addDoc(collection(fb().db, 'attempts'), { ...a, createdAt: serverTimestamp() })
  return ref.id
}

/**
 * Fallback when Pip's server is unavailable: one vote per saved exam attempt with its misconception
 * tags (never lesson text). The rules check the attempt exists, is the voter's own and is for this
 * pack, and each attempt can vote once, so nobody can inflate the counts.
 */
export async function addClassVote(classCode: string, packId: string, attemptId: string, uid: string, tags: string[]): Promise<void> {
  if (!ok() || tags.length === 0) return
  await setDoc(doc(fb().db, 'classes', classCode, 'stats', packId, 'votes', attemptId), {
    uid,
    tags: [...new Set(tags)].slice(0, 12),
    createdAt: serverTimestamp(),
  })
}

/** Class totals: counts from Pip's server plus the client votes. */
export async function getClassStats(classCode: string, packId: string): Promise<Record<string, number>> {
  if (!ok()) return {}
  const ref = doc(fb().db, 'classes', classCode, 'stats', packId)
  const [s, votes] = await Promise.all([getDoc(ref), getDocs(query(collection(ref, 'votes'), limit(2000)))])
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries((s.data() as Record<string, unknown> | undefined) ?? {})) if (typeof v === 'number') out[k] = v
  for (const v of votes.docs) for (const t of (v.get('tags') as unknown[]) ?? []) if (typeof t === 'string') out[t] = (out[t] ?? 0) + 1
  return out
}

export function newClassCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
  let s = ''
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  for (const b of bytes) s += alphabet[b % alphabet.length]
  return s
}

// ---------- Hall of lessons ----------
// Opt-in, public to signed-in users. Only lessons that made Pip pass, after moderation, under a
// generated nickname. Teachers never see unshared lessons.

export interface HallLesson {
  uid: string
  packId: string
  topic: string
  lesson: string
  score: number
  total: number
  nickname: string
  moderated: true
}

export async function shareToHall(h: HallLesson): Promise<string | null> {
  if (!ok()) return null
  const ref = await addDoc(collection(fb().db, 'hall'), { ...h, createdAt: serverTimestamp() })
  return ref.id
}

export async function listHall(max = 60): Promise<{ id: string; h: HallLesson; at: number }[]> {
  if (!ok()) return []
  const snap = await getDocs(query(collection(fb().db, 'hall'), orderBy('createdAt', 'desc'), limit(max)))
  return snap.docs.map((d) => {
    const data = d.data() as HallLesson & { createdAt?: Timestamp }
    return { id: d.id, h: data, at: data.createdAt?.toMillis() ?? 0 }
  })
}

export async function removeFromHall(id: string): Promise<void> {
  if (!ok()) return
  await deleteDoc(doc(fb().db, 'hall', id))
}
