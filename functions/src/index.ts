// Pip Cloud Functions (2nd gen). Needs the Blaze plan to deploy.
// - setRole: callable, sets a "teacher" or "student" custom claim.
// - onAttemptCreated: server-side class stats aggregation (replaces client increments when the
//   Remote Config flag `server_stats` is on), so clients can no longer write counters.
// - weeklyTeacherReport: scheduled Genkit flow that writes a short report per class pack and,
//   if the Trigger Email extension is installed and the teacher has an email, queues an email.
// - teacherReportNow: callable version of the same flow for the dashboard button.
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getRemoteConfig } from 'firebase-admin/remote-config'
import { setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { onDocumentCreated } from 'firebase-functions/v2/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions'
import { attemptTags, type AttemptAnswer, type PackQuestion } from './tags.js'
import { reportFlow } from './report.js'

initializeApp()
setGlobalOptions({ region: 'us-central1', maxInstances: 5 })
const db = getFirestore()

// ---------- Roles ----------

export const setRole = onCall({ enforceAppCheck: true }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.')
  const role = req.data?.role
  if (role !== 'teacher' && role !== 'student') throw new HttpsError('invalid-argument', 'role must be teacher or student')
  await getAuth().setCustomUserClaims(req.auth.uid, { role })
  await db.doc(`users/${req.auth.uid}`).set({ role, roleSetAt: FieldValue.serverTimestamp() }, { merge: true })
  return { role }
})

// ---------- Stats aggregation ----------

interface AttemptDoc {
  uid: string
  packId: string
  answers: AttemptAnswer[]
  serverStats?: boolean
}

export const onAttemptCreated = onDocumentCreated('attempts/{attemptId}', async (event) => {
  const a = event.data?.data() as AttemptDoc | undefined
  if (!a?.serverStats) return // client already counted it (flag off)
  const pack = (await db.doc(`packs/${a.packId}`).get()).data() as { classCode?: string; questions?: PackQuestion[] } | undefined
  if (!pack?.classCode || !pack.questions) return
  const tags = attemptTags(pack.questions, a.answers ?? [])
  if (tags.length === 0) return
  const inc: Record<string, FieldValue> = {}
  for (const t of tags) inc[t] = FieldValue.increment(1)
  await db.doc(`classes/${pack.classCode}/stats/${a.packId}`).set(inc, { merge: true })
  logger.info('stats', { pack: a.packId, tags: tags.length })
})

// ---------- Weekly teacher report (Genkit) ----------

async function reportModel(): Promise<string> {
  // Model names come from Remote Config (server template), never hard-coded in logic.
  try {
    const t = getRemoteConfig().initServerTemplate({ defaultConfig: { cloud_model_report: 'gemini-3.5-flash-lite' } })
    await t.load()
    return t.evaluate().getString('cloud_model_report')
  } catch {
    return 'gemini-3.5-flash-lite'
  }
}

async function reportsFor(ownerUid?: string): Promise<number> {
  // One filter per query, so no composite index is needed.
  const q = ownerUid ? db.collection('packs').where('ownerUid', '==', ownerUid) : db.collection('packs').where('classCode', '!=', null)
  const packs = { docs: (await q.limit(200).get()).docs.filter((d) => d.get('classCode')) }
  const model = await reportModel()
  let n = 0
  for (const p of packs.docs) {
    const pack = p.data() as { topic: string; ownerUid: string; classCode: string }
    const stats = ((await db.doc(`classes/${pack.classCode}/stats/${p.id}`).get()).data() ?? {}) as Record<string, number>
    if (Object.keys(stats).length === 0) continue
    const report = await reportFlow({ topic: pack.topic, stats, model })
    await db.doc(`reports/${pack.ownerUid}_${p.id}_${report.week}`).set({
      ownerUid: pack.ownerUid,
      packId: p.id,
      topic: pack.topic,
      ...report,
      createdAt: FieldValue.serverTimestamp(),
    })
    // Trigger Email extension (optional): writes to the `mail` collection it watches.
    const email = (await getAuth().getUser(pack.ownerUid).catch(() => null))?.email
    if (email) {
      await db.collection('mail').add({
        to: email,
        message: { subject: `Pip weekly report: ${pack.topic}`, text: `${report.summary}\n\nNext lesson idea: ${report.nextStep}` },
      })
    }
    n++
  }
  return n
}

export const weeklyTeacherReport = onSchedule({ schedule: 'every monday 07:00', timeZone: 'Etc/UTC' }, async () => {
  const n = await reportsFor()
  logger.info('weekly reports', { n })
})

export const teacherReportNow = onCall({ enforceAppCheck: true, timeoutSeconds: 120 }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.')
  return { reports: await reportsFor(req.auth.uid) }
})
