import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attemptTags, cosineDistance, groupBy, sameIdea, memoryStrength, reminderFor, topTags, weekKey } from '../lib/shared.mjs'
import { attemptRow } from '../jobs/daily.mjs'
import { readServiceAccount } from '../lib/admin.mjs'

const DAY = 86_400_000

test('attemptTags counts each wrong answer tag once', () => {
  const qs = [{ id: 'q1', tags: ['', 'heavy-sinks', 'x', 'y'] }, { id: 'q2', tags: ['a', 'b', 'c', 'd'] }]
  const tags = attemptTags(qs, [
    { qid: 'q1', answer: 'B', correct: false },
    { qid: 'q1', answer: 'B', correct: false },
    { qid: 'q2', answer: 'unsure', correct: false },
    { qid: 'q2', answer: 'A', correct: true },
  ])
  assert.deepEqual(tags.sort(), ['heavy-sinks', 'not-covered'])
})

test('topTags ignores other and sorts', () => {
  assert.deepEqual(topTags({ other: 9, a: 1, b: 3 }), [['b', 3], ['a', 1]])
})

test('weekKey', () => {
  assert.equal(weekKey(new Date(Date.UTC(2026, 10, 26))), '2026-W48')
})

test('reminderFor picks a fading topic once per fade and once a day', () => {
  const now = Date.UTC(2026, 10, 26)
  const progress = { topics: { p1: { topic: 'Floating', last: now - 3 * DAY, passes: 0, best: 1 }, p2: { topic: 'Fresh', last: now, passes: 2, best: 1 } } }
  assert.ok(memoryStrength(progress.topics.p1, now) < 0.5)
  assert.equal(reminderFor(progress, {}, now)?.packId, 'p1')
  assert.equal(reminderFor(progress, { p1: progress.topics.p1.last }, now), null, 'already reminded since the last exam')
  assert.equal(reminderFor(progress, {}, now, now - 3_600_000), null, 'pushed an hour ago')
})

test('groupBy groups near items', async () => {
  const items = [
    { id: 'a', v: [1, 0] },
    { id: 'b', v: [0.99, 0.05] },
    { id: 'c', v: [0, 1] },
  ]
  const groups = await groupBy(items, async (it) => items.filter((o) => cosineDistance(it.v, o.v) < 0.12).map((o) => o.id))
  assert.deepEqual(groups.map((g) => g.map((m) => m.id)), [['a', 'b'], ['c']])
})

test('attemptRow is anonymous', () => {
  const row = attemptRow('x1', { uid: 'real-uid', packId: 'p', score: 3, lesson: 'one two three', answers: [{ inferenceSource: 'ON_DEVICE' }, { inferenceSource: 'IN_CLOUD' }] })
  assert.equal(row.lesson_words, 3)
  assert.equal(row.on_device, 1)
  assert.notEqual(row.user_hash, 'real-uid')
  assert.ok(!JSON.stringify(row).includes('one two three'))
})

test('readServiceAccount accepts JSON or base64, rejects partial keys', () => {
  const sa = { project_id: 'p', client_email: 'e', private_key: 'k' }
  assert.equal(readServiceAccount(JSON.stringify(sa)).project_id, 'p')
  assert.equal(readServiceAccount(Buffer.from(JSON.stringify(sa)).toString('base64')).client_email, 'e')
  assert.equal(readServiceAccount(''), null)
  assert.throws(() => readServiceAccount('{"project_id":"p"}'))
})

test('groupBy keeps right and wrong lessons apart even when the wording is close', async () => {
  const v = [1, 0, 0]
  const items = [
    { id: 'wrong1', v, tags: ['lighter-floats'] },
    { id: 'wrong2', v, tags: ['lighter-floats'] },
    { id: 'right', v, tags: [] },
    { id: 'other', v, tags: ['air-floats', 'lighter-floats'] },
  ]
  const groups = await groupBy(items, async (it) => items.filter((o) => cosineDistance(it.v, o.v) < 0.12).map((o) => o.id), sameIdea)
  const ids = groups.map((g) => g.map((x) => x.id).sort().join(','))
  assert.deepEqual(ids, ['wrong1,wrong2', 'right', 'other'])
})
