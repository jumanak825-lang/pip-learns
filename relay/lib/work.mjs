// Server work shared by the API (on demand) and the daily jobs (GitHub Actions schedule).
// Replaces the Cloud Functions (which need the Blaze plan): roles, class stats, vector search,
// teacher reports.
import { FieldValue } from 'firebase-admin/firestore'
import { auth, db } from './admin.mjs'
import { attemptTags, cosineDistance, groupBy, sameIdea } from './shared.mjs'
import { embed, groupLabel, hasGemini, reportFlow } from './gemini.mjs'
import { rc } from './config.mjs'

// ---------- Roles ----------

export async function setRole(uid, role) {
  if (role !== 'teacher' && role !== 'student') throw httpError(400, 'role must be teacher or student')
  await auth().setCustomUserClaims(uid, { role })
  await db().doc(`users/${uid}`).set({ role, roleSetAt: FieldValue.serverTimestamp() }, { merge: true })
  return { role }
}

// ---------- Class stats + embedding of one attempt ----------

/**
 * Count one attempt's misconceptions into its class stats, once. Also stores an embedding of the
 * lesson for vector search (server-only collection; the lesson text itself is not copied).
 */
export async function processAttempt(uid, attemptId) {
  if (typeof attemptId !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(attemptId)) throw httpError(400, 'bad attempt id')
  const store = db()
  const aSnap = await store.doc(`attempts/${attemptId}`).get()
  if (!aSnap.exists) throw httpError(404, 'attempt not found')
  const a = aSnap.data()
  if (a.uid !== uid) throw httpError(403, 'not your attempt')
  const pSnap = await store.doc(`packs/${a.packId}`).get()
  const pack = pSnap.data()
  if (!pack?.classCode) return { counted: false, embedded: false, reason: 'not a class pack' }

  // Exactly once: the marker doc is created in the same transaction as the increments.
  const tags = attemptTags(pack.questions, a.answers)
  const counted = await store.runTransaction(async (tx) => {
    const mark = store.doc(`statsDone/${attemptId}`)
    if ((await tx.get(mark)).exists) return false
    // Already counted by the client fallback (a verified vote for this attempt).
    if ((await tx.get(store.doc(`classes/${pack.classCode}/stats/${a.packId}/votes/${attemptId}`))).exists) return false
    tx.create(mark, { packId: a.packId, at: FieldValue.serverTimestamp() })
    if (tags.length) {
      const inc = {}
      for (const t of tags) inc[t] = FieldValue.increment(1)
      tx.set(store.doc(`classes/${pack.classCode}/stats/${a.packId}`), inc, { merge: true })
    }
    return true
  })

  let embedded = false
  if (counted && hasGemini() && typeof a.lesson === 'string' && a.lesson.trim().length >= 20) {
    try {
      const v = await embed(a.lesson)
      await store.doc(`embeddings/${attemptId}`).set({
        packId: a.packId,
        uid,
        score: a.score ?? 0,
        tags,
        vector: FieldValue.vector(v),
        createdAt: FieldValue.serverTimestamp(),
      })
      embedded = true
    } catch (e) {
      console.warn('[pip] embedding failed', e.message)
    }
  }
  return { counted, embedded, tags: tags.length }
}

// ---------- Vector search: group similar explanations ----------

/** Cosine distance under this counts as "the same kind of explanation". */
const SAME = 0.12

/**
 * Groups a class pack's lessons by meaning with Firestore vector search (findNearest), then labels
 * each group in a few words. Teachers see group sizes, scores and labels, never a lesson's text.
 */
export async function similarGroups(uid, packId) {
  if (typeof packId !== 'string' || packId.length > 120) throw httpError(400, 'bad pack id')
  const store = db()
  const pack = (await store.doc(`packs/${packId}`).get()).data()
  if (!pack) throw httpError(404, 'pack not found')
  if (pack.ownerUid !== uid) throw httpError(403, 'only the teacher who made this pack')
  if (!hasGemini()) throw httpError(503, 'vector search is not configured')

  const docs = (await store.collection('embeddings').where('packId', '==', packId).limit(200).get()).docs
  const items = docs.map((d) => ({ id: d.id, score: d.get('score') ?? 0, tags: d.get('tags') ?? [], vector: d.get('vector').toArray() }))
  if (items.length === 0) return { groups: [], lessons: 0 }

  const nearest = async (it) => {
    const snap = await store
      .collection('embeddings')
      .where('packId', '==', packId)
      .findNearest({ vectorField: 'vector', queryVector: FieldValue.vector(it.vector), limit: 50, distanceMeasure: 'COSINE', distanceThreshold: SAME })
      .get()
    return snap.docs.map((d) => d.id)
  }
  let groups
  try {
    groups = await groupBy(items, nearest, sameIdea)
  } catch (e) {
    // Index still building, or not created yet: same grouping with a plain scan.
    console.warn('[pip] findNearest failed, scanning instead:', e.message)
    groups = await groupBy(items, async (it) => items.filter((o) => cosineDistance(it.vector, o.vector) < SAME).map((o) => o.id), sameIdea)
  }

  const model = await rc('cloud_model_report')
  const out = []
  for (const g of groups.slice(0, 6)) {
    const lessons = []
    for (const m of g.slice(0, 6)) {
      const l = (await store.doc(`attempts/${m.id}`).get()).get('lesson')
      if (typeof l === 'string') lessons.push(l)
    }
    const tagCount = {}
    for (const m of g) for (const t of m.tags) tagCount[t] = (tagCount[t] ?? 0) + 1
    out.push({
      size: g.length,
      avgScore: Math.round((g.reduce((s, m) => s + m.score, 0) / g.length) * 10) / 10,
      topTags: Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t]) => t),
      label: lessons.length ? await groupLabel(model, pack.topic, lessons).catch(() => 'Similar explanations') : 'Similar explanations',
    })
  }
  return { groups: out, lessons: items.length }
}

// ---------- Teacher reports (Genkit) ----------

/** Writes this week's report for each class pack (one teacher's, or all). Returns the reports. */
export async function teacherReports(ownerUid) {
  const store = db()
  const q = ownerUid ? store.collection('packs').where('ownerUid', '==', ownerUid) : store.collection('packs').where('classCode', '!=', null)
  const packs = (await q.limit(200).get()).docs.filter((d) => d.get('classCode'))
  const model = await rc('cloud_model_report')
  const out = []
  for (const p of packs) {
    const pack = p.data()
    const stats = await classCounts(pack.classCode, p.id)
    if (Object.keys(stats).length === 0) continue
    const report = await reportFlow()({ topic: pack.topic, stats, model })
    await store.doc(`reports/${pack.ownerUid}_${p.id}_${report.week}`).set({
      ownerUid: pack.ownerUid,
      packId: p.id,
      topic: pack.topic,
      ...report,
      createdAt: FieldValue.serverTimestamp(),
    })
    out.push({ ownerUid: pack.ownerUid, packId: p.id, topic: pack.topic, ...report })
  }
  return out
}

/** Class totals: server counters plus client fallback votes (one per attempt). */
export async function classCounts(code, packId) {
  const ref = db().doc(`classes/${code}/stats/${packId}`)
  const [s, votes] = await Promise.all([ref.get(), ref.collection('votes').limit(5000).get()])
  const out = {}
  for (const [k, v] of Object.entries(s.data() ?? {})) if (typeof v === 'number') out[k] = v
  for (const v of votes.docs) for (const t of v.get('tags') ?? []) if (typeof t === 'string') out[t] = (out[t] ?? 0) + 1
  return out
}

export function httpError(status, message) {
  const e = new Error(message)
  e.status = status
  return e
}
