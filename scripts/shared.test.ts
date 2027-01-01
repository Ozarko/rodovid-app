import assert from 'node:assert/strict'
import test from 'node:test'
import { graphOf } from '../src/features/family-ui/graph.ts'
import { closest, sharedIn } from '../src/features/family-ui/shared.ts'

const graph = graphOf(
  [
    { id: 'dad', display_name: 'Батько', sex: 'M' },
    { id: 'mum', display_name: 'Мати', sex: null },
    { id: 'son', display_name: 'Син', sex: 'M' },
    { id: 'girl', display_name: 'Донька', sex: 'F' },
    { id: 'baby', display_name: 'Дитя', sex: null },
    { id: 'wife', display_name: 'Невістка', sex: 'F' },
  ],
  [
    { family_id: 'f', person_id: 'dad', role: 'husband' },
    { family_id: 'f', person_id: 'mum', role: 'wife' },
    ...['son', 'girl', 'baby'].map((person_id) => ({ family_id: 'f', person_id, role: 'child' })),
    { family_id: 'g', person_id: 'son', role: 'husband' },
    { family_id: 'g', person_id: 'wife', role: 'wife' },
  ],
)
const event = (person_id: string | null, kind: string, date_text: string | null, family_id: string | null = null) => ({
  ...{ id: `${kind} ${person_id ?? family_id ?? ''}`, person_id, family_id, kind, date_text, place: null },
})
const all = [
  event('dad', 'BIRT', '1900'),
  event('son', 'BIRT', '5 MAY 1925'),
  event('girl', 'BIRT', '1930'),
  event('baby', 'BIRT', '1935'),
  event(null, 'MARR', '1950', 'g'),
  event('dad', 'DEAT', '1960'),
  event('mum', 'DEAT', null),
]
const told = (id: string, passed = true) => {
  const person = graph.get(id)
  assert.ok(person)
  const own = all.filter(({ person_id }) => person_id === id)
  const theirs = all.filter(({ person_id }) => person_id !== id)
  return sharedIn({ graph, person, own, theirs, passed }).map(({ year, words }) => `${year ?? ''} ${words}`)
}

void test('what happens to one of the family happens to the closest', () => {
  const children = ['1925 Народився син', '1930 Народилася донька', '1935 Народилася дитина', '1950 Одружився син']
  assert.deepEqual(told('dad'), children)
  // Her own dates are unknown: only her children are surely events of her life.
  assert.deepEqual(told('mum'), children.slice(0, 3))
  assert.deepEqual(told('son', false), ['1930 Народилася сестра', '1935 Народження в родині', '1960 Помер батько'])
})
void test('nothing is told of a time when the person was not there', () => {
  // The elder brother was born before her.
  assert.deepEqual(told('girl', false), ['1935 Народження в родині', '1950 Одружився брат', '1960 Помер батько'])
  // She has passed, and nobody knows when.
  assert.deepEqual(told('girl'), [])
  assert.deepEqual(told('wife', false), [])
})
void test('only the closest are asked for', () => {
  const girl = graph.get('girl')
  assert.ok(girl)
  assert.deepEqual(closest(graph, girl), { people: ['baby', 'dad', 'mum', 'son'], families: ['g'] })
})
