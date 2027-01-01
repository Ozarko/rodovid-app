import assert from 'node:assert/strict'
import { test } from 'node:test'
import { graphOf } from '../src/features/family-ui/graph.ts'
import { proposalOf } from '../src/features/family-ui/proposal.ts'
import { findingsOf, type Ground, type Happened } from '../src/features/family-ui/trial.ts'

const people = [
  { id: 'me', display_name: 'Іван Вигаданий', sex: 'M' },
  { id: 'mum', display_name: 'Ганна Вигадана', sex: 'F' },
  { id: 'dad', display_name: 'Петро Вигаданий', sex: 'M' },
]
const graph = graphOf(people, [
  { family_id: 'f', person_id: 'mum', role: 'wife' },
  { family_id: 'f', person_id: 'dad', role: 'husband' },
  { family_id: 'f', person_id: 'me', role: 'child' },
])
const event = (id: string, person_id: string, kind: string, date_text: string | null): Happened => ({
  ...{ id, person_id, kind, date_text, family_id: null, place: null, notes: null, title: null, region: null },
})
const person = graph.get('me')
assert.ok(person)
const ground: Ground = {
  ...{ graph, person, about: { display_name: 'Іван Вигаданий', notes: null }, addresses: [] },
  events: [event('b', 'me', 'BIRT', 'ABT 1900'), event('d', 'me', 'DEAT', '5 MAY 1950'), event('m', 'mum', 'BIRT', '1880'), event('p', 'dad', 'DEAT', '1910')],
  mentions: [{ person_id: null, event_id: 'd', page: 'арк. 5', source_text: null, sources: { title: 'Вигадана книга' } }],
}
const fact = (date_text: string | null) => ({ title: null, date_text, place: null, notes: null, region: null })
const today = new Date('2027-01-01')
const found = (kind: string, changes: unknown, on = ground) => findingsOf(proposalOf(kind, changes), on, () => '1900–1950', today)
const redate = (id: string, kind: string, was: string, to: string) => ({ events: [{ id, kind, was: fact(was), to: fact(to) }] })

void test('a date inside the one already told makes it finer', () => {
  const [one, ...rest] = found('edit', redate('b', 'BIRT', 'ABT 1900', '3 MAR 1901'))
  assert.equal(one?.tone, 'good')
  assert.equal(rest.length, 0)
})
void test('a date against a source names that source', () => {
  const [one] = found('edit', redate('d', 'DEAT', '5 MAY 1950', '5 MAY 1951'))
  assert.ok(one)
  assert.equal(one.tone, 'look')
  assert.match(one.say, /суперечить.*Вигадана книга, арк\. 5/)
})
void test('dates the closest family makes impossible are told', () => {
  const says = found('edit', redate('b', 'BIRT', 'ABT 1900', '1 JAN 1885')).map(({ say }) => say).join('\n')
  assert.match(says, /Ганна Вигадана має щонайбільше/)
  const late = found('edit', redate('b', 'BIRT', 'ABT 1900', '1 JAN 1920')).map(({ say }) => say).join('\n')
  assert.match(late, /народжується після смерті: Петро/)
})
void test('a record that has changed since stops the change, the gravest first', () => {
  const [one] = found('edit', redate('b', 'BIRT', '1899', '3 MAR 1901'))
  assert.equal(one?.tone, 'stop')
  // It is weighed against the tree of today, not against what its author saw.
  const [, next] = found('edit', redate('d', 'DEAT', '1951', '5 JUN 1951'))
  assert.match(next?.say ?? '', /суперечить/)
  const [gone] = found('edit', redate('lost', 'RESI', '1899', '1901'))
  assert.match(gone?.say ?? '', /вже немає/)
})
void test('a second birth and a day that has not come are noticed', () => {
  const says = found('edit', { events: [{ kind: 'BIRT', to: fact('1 JAN 1901') }, { kind: 'RESI', to: fact('2040') }] }).map(({ say }) => say)
  assert.ok(says.some((say) => say.includes('Народження записано двічі')))
  assert.ok(says.some((say) => say.includes('ще не настала')))
  assert.ok(says.every((say) => !/[A-Z]{3}/.test(say)))
})
void test('dates inside the reasons are said in words', () => {
  const baptised = { ...ground, events: [...ground.events, event('c', 'me', 'CHR', '19 JUL 1900')] }
  const says = found('edit', redate('b', 'BIRT', 'ABT 1900', '20 JUL 1900'), baptised).map(({ say }) => say)
  assert.ok(says.some((say) => say.includes('Хрещення, 19 липня 1900')))
})
void test('a new relative is tried as a parent and looked for among namesakes', () => {
  const says = found('relative', { name: 'петро  вигаданий', link: 'child', sex: 'M', events: [{ kind: 'BIRT', date_text: '1905' }] }).map(({ say }) => say)
  assert.ok(says.some((say) => say.includes('вже є людина з таким ім’ям: Петро Вигаданий')))
  assert.ok(says.some((say) => say.includes('Іван Вигаданий має щонайбільше')))
  assert.deepEqual(found('relative', { name: 'Нова Вигадана', link: 'sibling', sex: 'F', family_id: 'f', events: [{ kind: 'BIRT', date_text: '1903' }] }), [])
})
void test('removing what stands on a source is never silent, and other proposals are left alone', () => {
  assert.match(found('edit', { events: [{ id: 'd', kind: 'DEAT', was: fact('5 MAY 1950'), remove: true }] })[0]?.say ?? '', /хочуть видалити/)
  assert.deepEqual(found('removal', { evidence: '' }), [])
})
