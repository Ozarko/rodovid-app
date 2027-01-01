import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lasting, roomsOf, verdict } from '../src/features/admin/growth.ts'
import { limits, overviewSchema } from '../src/features/admin/limits.ts'
import { waiting } from '../src/features/admin/waiting.ts'

const now = new Date('2027-03-01T12:00:00Z')
const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
const MB = 1_000_000
interface Told {
  files?: number
  month?: number
  since?: string | null
  database?: number
  days?: [number, number][]
}
const overview = ({ files = 0, month = 0, since = ago(100), database = 0, days = [] }: Told) =>
  overviewSchema.parse({
    database_bytes: database,
    buckets: [{ id: 'a', files: 2, bytes: files, unsized: 0, month_bytes: month, since }],
    ...{ accounts: 1, members: 1, without_access: 0, signed_in_this_month: 1, signed_in_30_days: 1, read_only: false },
    database_days: days.map(([age, bytes]) => ({ day: ago(age).slice(0, 10), bytes })),
  })
const rooms = (told: Told) => roomsOf(overview(told), now)
const paces = (told: Told) => rooms(told).map(({ pace }) => pace)
const unknown = 'Темпи поки не порахувати: замало днів спостереження.'

void test('the pace of the files is told once they are a month old', () => {
  assert.equal(paces({ files: 400 * MB, month: 40 * MB })[0], 'За 30 днів +40 МБ. Такими темпами місця вистачить приблизно на 15 місяців.')
  assert.equal(paces({ files: 400 * MB, month: 400 * MB, since: ago(12) })[0], unknown)
  assert.equal(paces({ files: 400 * MB, month: 1 })[0], 'За 30 днів майже не змінилося.')
  assert.equal(paces({ files: 10 * MB, month: MB })[0], 'За 30 днів +1 МБ. Такими темпами місця вистачить більш як на 10 років.')
})
void test('the pace of the database comes from the measure nearest to a month', () => {
  assert.equal(paces({ database: 40 * MB, days: [[2, 1]] })[1], unknown)
  assert.match(paces({ database: 40 * MB, days: [[90, 1], [35, 30 * MB], [3, 39 * MB]] })[1] ?? '', /^За 35 днів \+10 МБ\./)
  assert.match(paces({ database: 40 * MB, days: [[12, 30 * MB], [8, 39 * MB]] })[1] ?? '', /^За 12 днів \+10 МБ\./)
  assert.equal(paces({ database: 20 * MB, days: [[30, 40 * MB]] })[1], 'За 30 днів стало менше на 20 МБ.')
})
void test('an answer of the older database still opens the page', () => {
  const old = overviewSchema.parse({
    ...{ database_bytes: 1, buckets: [{ id: 'a', files: 1, bytes: 1, unsized: 0 }] },
    ...{ accounts: 1, members: 1, without_access: 0, signed_in_this_month: 1 },
  })
  assert.deepEqual(roomsOf(old, now).map(({ pace }) => pace), [unknown, unknown])
})
void test('the first sentence says whether it fits', () => {
  assert.equal(verdict(rooms({ files: 410 * MB, database: 60 * MB })), 'Так, вкладаєтеся: файли займають 41 % межі, база займає 12 % межі.')
  assert.equal(verdict(rooms({ files: 850 * MB })), 'Поки вкладаєтеся, але місця лишилося мало: файли займають 85 % межі.')
  assert.equal(verdict(rooms({ files: 600 * MB, month: 200 * MB })), 'Поки вкладаєтеся, але файлам місця вистачить приблизно на 2 місяці.')
  assert.equal(verdict(rooms({ database: limits.database })), 'Ні, межу перевищено: база займає 100 % межі.')
  assert.match(verdict(rooms({}), true), /лише для читання/)
})
void test('the administrator is warned ahead of time', () => {
  const texts = (told: Told, readOnly = false) =>
    waiting({ now, nameOf: String, spaces: rooms(told), readOnly }).map(({ text }) => text)
  assert.deepEqual(texts({ files: 410 * MB, month: 10 * MB }), [])
  // Not half full yet, but at this pace it will not last the season.
  assert.deepEqual(texts({ files: 400 * MB, month: 300 * MB }), ['Файли: 400 МБ із 1 ГБ, вистачить приблизно на 2 місяці'])
  assert.deepEqual(texts({ files: 1100 * MB }), ['Межу перевищено. Файли: 1,1 ГБ із 1 ГБ'])
  assert.equal(texts({}, true).length, 1)
})
void test('time is said roughly', () => {
  assert.deepEqual([0.5, 1, 22, 60.5, 365, 800].map(lasting), ['менше ніж день', '1 день', '22 дні', '2 місяці', '12 місяців', '2 роки'])
})
