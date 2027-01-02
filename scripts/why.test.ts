import assert from 'node:assert/strict'
import { test } from 'node:test'
import { graphOf } from '../src/features/family-ui/graph.ts'
import { reasonOf, twinOf, yearsIn } from '../src/features/family-ui/why.ts'

const decided = [
  { kind: 'removal', person_id: 'p1', proposed_changes: { evidence: ' записано двічі ' } },
  { kind: 'removal', person_id: 'p1', proposed_changes: { evidence: 'давніша причина' } },
  { kind: 'removal', person_id: 'p2', proposed_changes: { evidence: '' } },
  {
    ...{ kind: 'edit', person_id: 'p3' },
    proposed_changes: {
      evidence: 'це інша людина',
      events: [
        { id: 'e1', kind: 'BIRT', remove: true },
        { id: 'e2', kind: 'DEAT' },
      ],
      addresses: [{ id: 'a1', remove: true }],
    },
  },
  { kind: 'photo', person_id: null, proposed_changes: { id: 'f1', evidence: 'нечітка', remove: true } },
  { kind: 'photo', person_id: null, proposed_changes: { id: 'f2', evidence: 'новий підпис' } },
]
const reason = (record_kind: string, record_id: string) => reasonOf({ record_kind, record_id }, decided)

void test('a record put away keeps the latest reason that was told', () => {
  assert.equal(reason('person', 'p1'), 'записано двічі')
  assert.equal(reason('event', 'e1'), 'це інша людина')
  assert.equal(reason('address', 'a1'), 'це інша людина')
  assert.equal(reason('photo', 'f1'), 'нечітка')
})
void test('a change that put nothing away is no reason', () => {
  for (const [kind, id] of [['person', 'p2'], ['person', 'p3'], ['event', 'e2'], ['photo', 'f2'], ['person', 'e1']] as const)
    assert.equal(reason(kind, id), undefined)
})
void test('a double is a namesake in the same family and nobody else', () => {
  const person = (id: string, display_name: string) => ({ id, display_name })
  const graph = graphOf(
    [person('a', 'Матвій'), person('b', 'Анна'), person('c', 'Матвій')],
    [
      { family_id: 'one', person_id: 'a', role: 'child' },
      { family_id: 'one', person_id: 'b', role: 'child' },
      { family_id: 'two', person_id: 'c', role: 'child' },
    ],
  )
  const ties = [{ person_id: 'x', family_id: 'one' }]
  assert.equal(twinOf('x', 'Матвій', ties, graph)?.id, 'a')
  assert.equal(twinOf('x', 'Іван', ties, graph), undefined)
  assert.equal(twinOf('x', undefined, ties, graph), undefined)
  assert.equal(twinOf('y', 'Матвій', ties, graph), undefined)
  // Once it is back in the tree, it is no double of itself.
  assert.equal(twinOf('a', 'Матвій', [{ person_id: 'a', family_id: 'one' }], graph), undefined)
})
void test('the years are of this person alone', () => {
  const events = [
    { person_id: 'a', kind: 'BIRT', date_text: '27 NOV 1837' },
    { person_id: 'x', kind: 'BIRT', date_text: '1859' },
  ]
  assert.equal(yearsIn('x', events), 'нар. 1859')
  assert.equal(yearsIn('b', events), undefined)
})
