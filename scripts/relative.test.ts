import assert from 'node:assert/strict'
import { test } from 'node:test'
import { relativeFrom } from '../src/features/family-ui/draft.ts'
import { graphOf } from '../src/features/family-ui/graph.ts'
import { alike, birthOf, likelyParent, otherParents, tiesOf } from '../src/features/family-ui/houses.ts'

type Row = [family: string, person: string, role: string]
const treeOf = (names: Record<string, string>, rows: Row[]) =>
  graphOf(
    Object.entries(names).map(([id, display_name]) => ({ id, display_name })),
    rows.map(([family_id, person_id, role]) => ({
      family_id,
      person_id,
      role,
    })),
  )
const names = {
  ivan: 'Вигадка Іван',
  olha: 'Вигадка Ольга',
  petro: 'Вигадка Петро',
  maria: 'Казка Марія',
  lev: 'Вигадка Лев',
  nadia: 'Вигадка Надія',
}
/** Ivan and Olha have Petro and Nadia. Petro has Lev with Maria. */
const rows: Row[] = [
  ['old', 'ivan', 'husband'],
  ['old', 'olha', 'wife'],
  ['old', 'petro', 'child'],
  ['old', 'nadia', 'child'],
  ['new', 'petro', 'husband'],
  ['new', 'maria', 'wife'],
  ['new', 'lev', 'child'],
]
function offered(id: string, more: Row[] = [], base = rows) {
  const graph = treeOf(names, [...base, ...more])
  const person = graph.get(id)
  assert.ok(person)
  const ties = tiesOf(graph, person)
  return {
    labels: ties.map(({ label }) => label),
    into: (label: string) => ties.find((tie) => tie.label === label)?.into,
  }
}

void test('known parents are not offered again, and a sibling joins them', () => {
  const { labels, into } = offered('petro')
  assert.deepEqual(labels, ['Дружина', 'Син', 'Донька', 'Брат', 'Сестра'])
  assert.deepEqual(into('Брат'), [{ id: 'old', label: 'Вигадка Іван і Вигадка Ольга' }])
})
void test('the missing parent joins the family of the known one', () => {
  const { labels, into } = offered(
    'petro',
    [],
    [
      ['old', 'olha', 'wife'],
      ['old', 'petro', 'child'],
    ],
  )
  assert.ok(!labels.includes('Мати'))
  assert.deepEqual(into('Батько'), [{ id: 'old', label: 'Вигадка Ольга' }])
})
void test('without a family of birth there are parents to add, but no siblings', () => {
  const { labels, into } = offered('maria')
  assert.deepEqual(labels, ['Батько', 'Мати', 'Чоловік', 'Син', 'Донька'])
  assert.deepEqual(
    into('Батько')?.map(({ id }) => id),
    [undefined],
  )
})
void test('someone without any ties can be given everyone but siblings', () => {
  const { labels, into } = offered('ivan', [], [])
  assert.deepEqual(labels, ['Батько', 'Мати', 'Чоловік', 'Дружина', 'Син', 'Донька'])
  for (const label of labels) assert.equal(into(label)?.length, 1, label)
})
const sexes: Record<string, string> = { ivan: 'M', olha: 'F', petro: 'M', maria: 'F', lev: 'M' }
/** The same tree with the sex written down for everyone but Nadia. */
function kin(more: Row[] = [], base = rows) {
  const graph = treeOf(names, [...base, ...more])
  for (const [id, sex] of Object.entries(sexes)) Object.assign(graph.get(id) ?? {}, { sex })
  const one = (id: string) => {
    const node = graph.get(id)
    assert.ok(node)
    return node
  }
  return { graph, one }
}
void test('the other parent has the other place, and someone of unknown sex may be anyone', () => {
  const { graph, one } = kin()
  const ids = (id: string) => otherParents(graph, one(id)).map((node) => node.id)
  assert.deepEqual(ids('petro'), ['maria', 'nadia'])
  assert.deepEqual(ids('maria'), ['ivan', 'petro', 'nadia'])
  const { graph: later, one: of } = kin([['far', 'nadia', 'wife']])
  assert.ok(!otherParents(later, of('maria')).some(({ id }) => id === 'nadia'))
})
void test('the only partner is chosen in advance, and one of two is not', () => {
  const { graph, one } = kin()
  assert.equal(likelyParent(graph, one('petro'))?.id, 'maria')
  assert.equal(likelyParent(graph, one('lev')), undefined)
  const twice = kin([
    ['later', 'petro', 'husband'],
    ['later', 'nadia', 'wife'],
  ])
  assert.equal(likelyParent(twice.graph, twice.one('petro')), undefined)
})
void test('a child joins the family of both parents, or brings them together', () => {
  const { graph, one } = kin()
  assert.deepEqual(birthOf(one('petro'), one('maria'), graph), { family_id: 'new' })
  assert.deepEqual(birthOf(one('petro'), one('nadia'), graph), { partner_id: 'nadia' })
  assert.deepEqual(birthOf(one('petro'), undefined, graph), { family_id: undefined })
})
void test('without the other parent a child joins the only family of one parent', () => {
  const lone = kin([['later', 'petro', 'husband']])
  assert.deepEqual(birthOf(lone.one('petro'), undefined, lone.graph), { family_id: 'later' })
  const two = kin([
    ['later', 'petro', 'husband'],
    ['last', 'petro', 'husband'],
  ])
  assert.deepEqual(birthOf(two.one('petro'), undefined, two.graph), { family_id: undefined })
})
void test('a partner is offered only the families where the place is free', () => {
  const single: Row[] = [
    ['later', 'petro', 'husband'],
    ['later', 'nadia', 'child'],
    ['later', 'lev', 'child'],
  ]
  const { labels, into } = offered('petro', [], [...rows.slice(4, 6), ...single])
  assert.ok(!labels.includes('Чоловік'))
  assert.deepEqual(into('Дружина'), [
    { id: 'later', label: 'Спільні діти: Вигадка Надія і Вигадка Лев' },
    { id: undefined, label: 'Без спільних дітей у дереві' },
  ])
})
void test('two families of birth are both offered to a sibling', () => {
  const { into } = offered('lev', [
    ['foster', 'olha', 'wife'],
    ['foster', 'lev', 'child'],
  ])
  assert.deepEqual(
    into('Сестра')?.map(({ id }) => id),
    ['new', 'foster'],
  )
  assert.deepEqual(into('Батько'), [{ id: 'foster', label: 'Вигадка Ольга' }])
})
void test('similar names are found in any order, but one word is not enough', () => {
  const graph = treeOf({ a: 'Дем’янчук (Казка) Марія', b: 'Казка Марія', c: 'Вигадка Іван' }, [])
  const found = (name: string) => alike(graph, name).map(({ id }) => id)
  assert.deepEqual(found('марія казка'), ['a', 'b'])
  assert.deepEqual(found("Дем'янчук Марія"), ['a'])
  assert.deepEqual(found('Вигадка Іван Петрович'), ['c'])
  assert.deepEqual(found('Марія'), [])
  assert.deepEqual(found(' '), [])
})
void test('the form of a relative becomes a proposal', () => {
  const said: Record<string, string> = {
    name: ' Вигадка  Ганна ',
    born: 'бл. 1890',
    birthplace: 'Вигадка',
  }
  const { wrong, changes } = relativeFrom({ link: 'child', sex: 'F', family_id: 'new' }, (key) => said[key] ?? '')
  assert.deepEqual(wrong, [])
  assert.deepEqual(changes, {
    ...{ link: 'child', sex: 'F', family_id: 'new', name: 'Вигадка Ганна' },
    events: [{ kind: 'BIRT', date_text: 'ABT 1890', place: 'Вигадка' }],
  })
})
