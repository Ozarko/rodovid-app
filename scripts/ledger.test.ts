import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ledger, linesOf, type Mention, type Request } from '../src/features/family-ui/ledger.ts'
import { proposalOf } from '../src/features/family-ui/proposal.ts'

const names = { person: (id: string) => `Людина ${id}`, event: (id: string) => `Подія ${id}`, family: () => 'Батько і Мати' }
const quote = { person_id: null, event_id: null, source_text: null, sources: { title: 'Вигадана книга' } }
const mentions: Mention[] = [
  { ...quote, event_id: 'b', page: 'арк. 5' },
  { ...quote, event_id: 'other', page: 'арк. 6' },
  { ...quote, person_id: '@X1@', page: 'арк. 7' },
  // A note about a whole family belongs to no single person.
  { ...quote, page: 'арк. 8' },
]
const known = {
  ...{ names, mentions, name: (id: string | null) => (id ? 'Вигадана Людина' : ''), years: () => 'нар. 1890' },
  ...{ author: () => 'Автор', pathOf: (id: string) => (id === 'old' ? 'photos/old/full.webp' : undefined) },
}
const request = (kind: string, proposed_changes: unknown, rest: Partial<Request> = {}): Request => ({
  ...{ id: 'q', kind, person_id: '@X1@', requested_by: 'u', created_at: '2026-12-31', status: 'pending' },
  ...{ proposed_changes, review_note: null, ...rest },
})
/** Rows of the table without its heading, cell by cell. */
const table = (...requests: Request[]) =>
  ledger(requests, known)
    .split('\r\n')
    .slice(1)
    .map((row) => row.slice(1, -1).split('","'))
/** What changes, from what and to what. */
const told = (kind: string, changes: unknown) => table(request(kind, changes)).map((row) => row.slice(7, 10))

void test('every row has the thirteen columns of the heading', () => {
  const [head] = ledger([], known).split('\r\n')
  assert.equal(head?.split(',').length, 13)
  const rows = table(request('removal', { evidence: 'двічі' }), request('note', { note: 'слово' }))
  assert.deepEqual(
    rows.map((row) => row.length),
    [13, 13],
  )
})
void test('an edit tells each field, its ground and what the archive says of these events', () => {
  const was = { date_text: 'ABT 1890', place: null, notes: null }
  const events = [{ id: 'b', kind: 'BIRT', was, to: { ...was, date_text: '1891' } }]
  const addresses = [{ to: { address: 'Вигадана вулиця, 1', from_date: '1950', to_date: null } }]
  const rows = table(request('edit', { evidence: 'зі спогадів', events, addresses }))
  assert.deepEqual(
    rows.map((row) => row.slice(3, 11)),
    [
      ['Народження, дата', 'близько 1890 року', '1891'],
      ['Адреса (нова)', '', 'Вигадана вулиця, 1, з 1950'],
    ].map((change) => ['Автор', '@X1@', 'Вигадана Людина', 'нар. 1890', ...change, 'зі спогадів']),
  )
  const pages = rows.map((row) => row[11]?.match(/арк\. \d/g))
  assert.deepEqual(pages, [
    ['арк. 5', 'арк. 7'],
    ['арк. 5', 'арк. 7'],
  ])
})
void test('a relative, a portrait and a removal are told in words', () => {
  const relative = { evidence: 'х', link: 'mother', name: 'Нова Людина', events: [{ kind: 'BIRT', place: 'Вигадка' }] }
  assert.deepEqual(told('relative', relative), [
    ['Нова людина, мати', '', 'Нова Людина'],
    ['Народження', '', 'Вигадка'],
  ])
  const path = 'proposals/u/1/full.webp'
  assert.deepEqual(told('portrait', { was: null, path }), [
    ['Портрет', '', 'новий'],
    ['Файл', '', path],
  ])
  assert.equal(told('portrait', { was: path, path: null }).length, 1)
  assert.deepEqual(told('removal', { evidence: 'двічі' }), [['Видалити людину з дерева', '', 'так']])
})
const was = {
  revision: 1,
  kind: 'photo',
  description: 'Подвір’я',
  date_text: '1950',
  events: ['e'],
  people: [],
  names: [],
}
const to = { kind: 'photo', description: 'Подвір’я', date_text: '1950', events: ['e'], people: [] }
void test('a photograph names its people, events and file, new or old', () => {
  const path = 'proposals/u/2/full.webp'
  const people = [{ id: 'a' }, { name: 'Сусід' }]
  assert.deepEqual(told('photo', { id: 'new', path, was: null, to: { ...to, people } }), [
    ['Світлина, опис', '', 'Подвір’я'],
    ['Світлина, коли', '', '1950'],
    ['Світлина, події', '', 'Подія e'],
    ['Світлина, люди', '', 'Людина a'],
    ['Світлина, люди не з дерева', '', 'Сусід'],
    ['Світлина, це', '', 'світлина'],
    ['Файл', '', path],
  ])
  const file = ['Файл', '', 'photos/old/full.webp']
  assert.deepEqual(told('photo', { id: 'old', was, to: { ...to, description: 'Хата' } }), [
    ['Світлина, опис', 'Подвір’я', 'Хата'],
    file,
  ])
  assert.deepEqual(told('photo', { evidence: 'х', id: 'old', was, remove: true }), [
    ['Світлина, видалити', 'є в архіві', ''],
    file,
  ])
})
void test('a proposal that only moves the marks on a photograph is not silent', () => {
  const lines = linesOf(proposalOf('photo', { id: 'old', was, to }), names)
  assert.deepEqual(lines, [{ what: 'Позначки облич на світлині', was: '', to: 'змінено' }])
})
void test('plain words and unknown shapes are still shown', () => {
  assert.deepEqual(told('correction', { note: 'Інше прізвище' }), [['Уточнення словами', '', 'Інше прізвище']])
  assert.match(ledger([request('edit', { evidence: 5, strange: 1 })], known), /не вдалося прочитати/)
})
void test('what people wrote never runs as a formula', () => {
  const evil = ['=ВИГАДКА("x")', '+1', '-1', '@SUM(1)', '\t=1']
  const rows = evil.map((evidence) => ledger([request('removal', { evidence })], known).split('\r\n')[1])
  rows.forEach((row, i) => {
    assert.ok(row?.includes(`"'${String(evil[i]).replaceAll('"', '""')}"`), evil[i])
  })
  // The ids of the import begin with the same sign and have to stay as they are.
  assert.ok(rows[0]?.includes('"@X1@"'))
})
