import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { FamilyInvite } from '../src/features/admin/admin-api.ts'
import { isTight, limits, overviewSchema, sizeOf, spacesOf } from '../src/features/admin/limits.ts'
import { isOpen, waiting, type Known } from '../src/features/admin/waiting.ts'

const now = new Date(2027, 0, 1, 12)
const at = (day: number, hour = 12) => new Date(2027, 0, day, hour).toISOString()
const base: Known = { now, nameOf: (id) => `Вигадана ${id}` }
const invite = (told: Partial<FamilyInvite>): FamilyInvite => ({
  ...{ id: 'i', reserved_email: 'vyhadka@example.invalid', person_id: 'p', role: 'viewer', reserved_at: null, finalized_at: null },
  ...{ failed_at: null, expires_at: at(2, 9), claimed_at: null, revoked_at: null },
  ...told,
})
const texts = (told: Partial<Known>) => waiting({ ...base, ...told }).map(({ text }) => text)
const spaces = (files: number, database = 0) =>
  spacesOf(
    overviewSchema.parse({
      ...{ database_bytes: database, buckets: [{ id: 'a', files: 2, bytes: files, unsized: 0 }] },
      ...{ accounts: 1, members: 1, without_access: 0, signed_in_this_month: 1 },
    }),
  )

void test('nothing waits when nothing is known or everything is in order', () => {
  assert.deepEqual(texts({}), [])
  assert.deepEqual(texts({ pending: [], invites: [], members: [{ user_id: 'u', person_id: 'p' }], spaces: spaces(1e6) }), [])
})
void test('proposals are counted and the oldest gives its date', () => {
  const since = (...dates: Date[]) => texts({ pending: dates.map((date) => ({ created_at: date.toISOString() })) })
  const old = new Date(2026, 11, 12, 12)
  assert.deepEqual(since(now), ['1 правка чекає з 1 січня'])
  assert.deepEqual(since(now, new Date(2027, 0, 1, 9), now), ['3 правки чекають, найдавніша з 1 січня'])
  assert.match(since(now, old)[0] ?? '', /^2 правки чекають, найдавніша з 12 грудня 2026$/)
  assert.match(since(...Array.from({ length: 5 }, () => now))[0] ?? '', /^5 правок чекають/)
})
void test('an invitation says when it runs out', () => {
  assert.deepEqual(texts({ invites: [invite({})] }), ['Запрошення спливає завтра: Вигадана p'])
  assert.deepEqual(texts({ invites: [invite({ expires_at: at(1, 20) })] }), ['Запрошення спливає сьогодні: Вигадана p'])
  assert.deepEqual(texts({ invites: [invite({ failed_at: at(1) })] }), ['Лист не надіслався: Вигадана p'])
  assert.match(texts({ invites: [invite({ expires_at: new Date(2026, 11, 30, 12).toISOString() })] })[0] ?? '', /^Запрошення минуло 30 грудня 2026: Вигадана p$/)
})
void test('an invitation that is over asks for nothing', () => {
  for (const over of [
    { claimed_at: at(1) },
    { revoked_at: at(1) },
    { expires_at: new Date(2026, 11, 20).toISOString() },
  ])
    assert.deepEqual(texts({ invites: [invite(over)] }), [])
  assert.deepEqual(texts({ invites: [invite({})], members: [{ user_id: 'u', person_id: 'p' }] }), [])
  // A newer invitation stands for the older one of the same person, in whatever order they come.
  const two = [invite({ id: 'old', expires_at: new Date(2026, 11, 31).toISOString() }), invite({ id: 'new' })]
  for (const invites of [two, [...two].reverse()])
    assert.deepEqual(waiting({ ...base, invites }).map(({ key }) => key), ['new'])
  assert.equal(isOpen(invite({}), now.getTime()), true)
  assert.equal(isOpen(invite({}), Date.parse(at(3))), false)
})
void test('room is mentioned only from seventy percent on', () => {
  assert.deepEqual(texts({ spaces: spaces(0.69 * limits.files) }), [])
  assert.deepEqual(texts({ spaces: spaces(0.7 * limits.files) }), ['Файли: 700 МБ із 1 ГБ'])
  assert.deepEqual(texts({ spaces: spaces(0, 0.8 * limits.database) }), ['Місця лишилося мало. База: 400 МБ із 500 МБ'])
  assert.deepEqual(spaces(0.8 * limits.files).map(isTight), [true, false])
})
void test('the most urgent comes first', () => {
  const errands = waiting({
    ...base,
    pending: [{ created_at: at(1) }],
    invites: [invite({}), invite({ id: 'f', person_id: 'f', failed_at: at(1) }), invite({ id: 'o', person_id: 'o', expires_at: new Date(2026, 11, 31).toISOString() })],
    members: [{ user_id: 'u', person_id: null }],
    spaces: spaces(0.75 * limits.files, 0.9 * limits.database),
  })
  assert.deepEqual(errands.map(({ key }) => key), ['database', 'f', 'proposals', 'i', 'o', 'files', 'nameless'])
  assert.deepEqual(new Set(errands.map(({ to }) => to)).size, 3)
})
void test('sizes are said the way people say them', () => {
  for (const [bytes, words] of [
    [0, 'менше 0,1 МБ'],
    [1_250_000, '1,3 МБ'],
    [412_000_000, '412 МБ'],
    [999_900_000, '1 ГБ'],
    [5_500_000_000, '5,5 ГБ'],
  ] as const)
    assert.equal(sizeOf(bytes), words)
})
