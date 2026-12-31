import { test } from 'node:test'
import assert from 'node:assert/strict'
import { graphOf, focus, dateText, pages } from '../src/features/family-ui/graph.ts'
import { layout } from '../src/features/family-ui/layout.ts'
const person = (id: string) => ({ id, display_name: id })
const row = (family_id: string, person_id: string, role: string) => ({ family_id, person_id, role })
void test('opaque focus and multiple families preserve distinct parents, partners and children', () => {
  const people = ['@I/3@', 'a', 'b', 'c', 'd'].map(person)
  const graph = graphOf(people, [
    row('x', 'a', 'wife'),
    row('x', 'b', 'husband'),
    row('x', '@I/3@', 'child'),
    row('y', 'a', 'wife'),
    row('y', 'c', 'husband'),
    row('y', '@I/3@', 'child'),
    row('y', 'd', 'child'),
  ])
  const current = focus(graph, '@I/3@')
  assert.ok(current)
  assert.deepEqual([...current.parents], ['a', 'b', 'c'])
  assert.deepEqual([...(graph.get('a')?.partners ?? [])], ['b', 'c'])
  assert.deepEqual([...(graph.get('a')?.children ?? [])], ['@I/3@', 'd'])
  assert.equal(layout(graph, current).points.length, 5)
  assert.equal(focus(graph, null), undefined)
  assert.equal(focus(graph, 'unknown'), undefined)
})
void test('cycles and invalid roles fail closed', () => {
  const people = ['a', 'b'].map(person)
  assert.throws(() =>
    graphOf(people, [row('1', 'a', 'wife'), row('1', 'b', 'child'), row('2', 'b', 'husband'), row('2', 'a', 'child')]),
  )
  assert.throws(() => graphOf(people, [row('x', 'b', 'parent')]))
})
void test('empty, unknown, exact GEDCOM dates and failed pages', async () => {
  assert.equal(graphOf([], []).size, 0)
  assert.equal(dateText(null), 'Дата невідома')
  assert.equal(dateText('ABT  18??'), 'ABT  18??')
  assert.deepEqual(await pages(() => Promise.resolve({ data: [], error: null })), [])
  await assert.rejects(pages(() => Promise.resolve({ data: null, error: true })))
})
void test('535 people, server cap below requested page, one node each', async () => {
  const rows = Array.from({ length: 535 }, (_, i) => person('p' + String(i)))
  const people = await pages((a) => Promise.resolve({ data: rows.slice(a, a + 100), error: null }))
  const graph = graphOf(
    people,
    people.map((p, i) => row('f', p.id, i ? 'child' : 'wife')),
  )
  const root = focus(graph, 'p534')
  assert.ok(root)
  const { points } = layout(graph, root)
  assert.equal(new Set(points.map((n) => n.p.id)).size, 535)
  assert.ok(points.every((n) => Number.isFinite(n.x + n.y)))
})
