// Pip's daily jobs, run by GitHub Actions on a schedule (.github/workflows/daily.yml). Free-plan
// stand-in for scheduled Cloud Functions and the Trigger Email and BigQuery Firebase Extensions.
//   1. Push reminders for "Pip forgets" (Firebase Cloud Messaging).
//   2. BigQuery export: a daily snapshot of anonymous learning data into the free BigQuery sandbox.
//   3. Weekly teacher reports (Genkit) on Mondays, emailed when SMTP is set up.
// Each job runs only if its secrets are set, and one failing job does not stop the others.
// Usage: node jobs/daily.mjs [push|bigquery|report|all]   (FORCE_REPORT=1 runs the report any day)
import { createHash } from 'node:crypto'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { FieldValue } from 'firebase-admin/firestore'
import { admin, auth, db, messaging, projectId, readServiceAccount } from '../lib/admin.mjs'
import { hasGemini } from '../lib/gemini.mjs'
import { reminderFor } from '../lib/shared.mjs'
import { teacherReports } from '../lib/work.mjs'

const APP_URL = process.env.APP_URL || 'https://pip-hackathon.web.app/'
const only = process.argv[2] || 'all'
const log = (...a) => console.log('[pip-jobs]', ...a)

// ---------- 1. Push reminders ----------

export async function pushReminders(now = Date.now(), test = process.env.PUSH_TEST === '1') {
  const users = await db().collection('users').where('push.on', '==', true).limit(1000).get()
  let sent = 0
  let dropped = 0
  for (const u of users.docs) {
    const push = u.get('push') ?? {}
    // Test mode (manual run only): one test notification to each opted-in device, state unchanged.
    const t = test ? null : reminderFor(u.get('progress'), push.reminded, now, push.lastPushAt ?? 0)
    if ((!t && !test) || typeof push.token !== 'string') continue
    try {
      await messaging().send({
        token: push.token,
        webpush: {
          data: t
            ? {
                title: 'Pip is forgetting',
                body: `Pip is forgetting "${t.m.topic}". A two-minute re-teach brings it back.`,
                link: APP_URL,
              }
            : { title: 'Pip test reminder', body: 'Reminders work. Pip will nudge you when a topic starts to fade.', link: APP_URL },
          headers: { TTL: String(20 * 3600), Urgency: 'normal' },
        },
      })
      if (t) await u.ref.update({ [`push.reminded.${t.packId}`]: t.m.last, 'push.lastPushAt': now })
      sent++
    } catch (e) {
      const code = e.errorInfo?.code ?? e.code
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-argument') {
        await u.ref.update({ 'push.on': false, 'push.token': FieldValue.delete() })
        dropped++
      } else log('push failed', code ?? e.message)
    }
  }
  log(`push: ${users.size} opted in, ${sent} sent, ${dropped} stale tokens removed`)
  return { optedIn: users.size, sent, dropped }
}

// ---------- 2. BigQuery export ----------

const hashId = (s) => createHash('sha256').update(`pip:${s}`).digest('hex').slice(0, 16)
const ts = (v) => (v?.toDate ? v.toDate().toISOString() : null)

/** Anonymous rows only: hashed user ids, scores, sources, tags. No lesson text, no emails. */
export function attemptRow(id, a) {
  const answers = Array.isArray(a.answers) ? a.answers : []
  return {
    attempt_id: id,
    pack_id: a.packId ?? null,
    user_hash: a.uid ? hashId(a.uid) : null,
    score: a.score ?? 0,
    total: answers.length,
    on_device: answers.filter((x) => x.inferenceSource === 'ON_DEVICE').length,
    in_cloud: answers.filter((x) => x.inferenceSource === 'IN_CLOUD').length,
    lesson_words: typeof a.lesson === 'string' ? a.lesson.trim().split(/\s+/).filter(Boolean).length : 0,
    created_at: ts(a.createdAt),
  }
}

const SCHEMAS = {
  attempts: [
    ['attempt_id', 'STRING'], ['pack_id', 'STRING'], ['user_hash', 'STRING'], ['score', 'INTEGER'], ['total', 'INTEGER'],
    ['on_device', 'INTEGER'], ['in_cloud', 'INTEGER'], ['lesson_words', 'INTEGER'], ['created_at', 'TIMESTAMP'],
  ],
  packs: [['pack_id', 'STRING'], ['topic', 'STRING'], ['questions', 'INTEGER'], ['is_class', 'BOOLEAN'], ['created_at', 'TIMESTAMP']],
  class_stats: [['pack_id', 'STRING'], ['tag', 'STRING'], ['count', 'INTEGER']],
}

export async function bigQueryExport() {
  const { BigQuery } = await import('@google-cloud/bigquery')
  const sa = readServiceAccount()
  const bq = new BigQuery({ projectId: sa.project_id, credentials: { client_email: sa.client_email, private_key: sa.private_key } })
  const dataset = bq.dataset(process.env.BQ_DATASET || 'pip_analytics')
  const [exists] = await dataset.exists()
  if (!exists) await dataset.create({ location: 'US' })

  const store = db()
  const attempts = (await store.collection('attempts').limit(20000).get()).docs.map((d) => attemptRow(d.id, d.data()))
  const packDocs = (await store.collection('packs').limit(5000).get()).docs
  const packs = packDocs.map((d) => ({
    pack_id: d.id,
    topic: String(d.get('topic') ?? '').slice(0, 120),
    questions: (d.get('questions') ?? []).length,
    is_class: Boolean(d.get('classCode')),
    created_at: ts(d.get('createdAt')),
  }))
  const stats = []
  for (const d of packDocs) {
    const code = d.get('classCode')
    if (!code) continue
    const s = (await store.doc(`classes/${code}/stats/${d.id}`).get()).data() ?? {}
    for (const [tag, count] of Object.entries(s)) if (typeof count === 'number') stats.push({ pack_id: d.id, tag, count })
  }

  // Load jobs (not streaming inserts): they work in the free BigQuery sandbox.
  const dir = mkdtempSync(join(tmpdir(), 'pip-bq-'))
  const out = {}
  for (const [name, rows] of Object.entries({ attempts, packs, class_stats: stats })) {
    const file = join(dir, `${name}.ndjson`)
    writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : ''))
    if (rows.length === 0) {
      out[name] = 0
      continue
    }
    await dataset.table(name).load(file, {
      sourceFormat: 'NEWLINE_DELIMITED_JSON',
      writeDisposition: 'WRITE_TRUNCATE',
      createDisposition: 'CREATE_IF_NEEDED',
      schema: { fields: SCHEMAS[name].map(([n, type]) => ({ name: n, type })) },
    })
    out[name] = rows.length
  }
  log('bigquery:', JSON.stringify(out))
  return out
}

// ---------- 3. Weekly teacher report + email ----------

export async function weeklyReports(force = process.env.FORCE_REPORT === '1') {
  if (!force && new Date().getUTCDay() !== 1) return log('report: not Monday, skipped'), null
  const reports = await teacherReports()
  let emailed = 0
  if (process.env.SMTP_URL && reports.length) {
    const { createTransport } = await import('nodemailer')
    const mail = createTransport(process.env.SMTP_URL)
    for (const r of reports) {
      const email = (await auth().getUser(r.ownerUid).catch(() => null))?.email
      if (!email) continue
      await mail.sendMail({
        from: process.env.MAIL_FROM || 'Pip <no-reply@pip-hackathon.web.app>',
        to: email,
        subject: `Pip weekly report: ${r.topic}`,
        text: `${r.summary}\n\nNext lesson idea: ${r.nextStep}\n\nOpen your class: ${APP_URL}`,
      })
      emailed++
    }
  }
  log(`report: ${reports.length} written, ${emailed} emailed${process.env.SMTP_URL ? '' : ' (no SMTP_URL, email off)'}`)
  return { reports: reports.length, emailed }
}

// ---------- main ----------

async function main() {
  if (!admin()) {
    log('FIREBASE_SERVICE_ACCOUNT is not set. Nothing to do.')
    return
  }
  log('project', projectId())
  const jobs = {
    push: pushReminders,
    bigquery: bigQueryExport,
    report: () => (hasGemini() ? weeklyReports() : log('report: GEMINI_API_KEY is not set, skipped')),
  }
  let failed = 0
  for (const [name, run] of Object.entries(jobs)) {
    if (only !== 'all' && only !== name) continue
    try {
      await run()
    } catch (e) {
      failed++
      console.error(`[pip-jobs] ${name} failed:`, e.message)
    }
  }
  process.exitCode = failed ? 1 : 0
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('jobs/daily.mjs')) await main()
