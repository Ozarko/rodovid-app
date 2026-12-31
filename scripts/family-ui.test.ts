import { test } from 'node:test'
import assert from 'node:assert/strict'
import { people, person, nodes, branch, relatives, fixture, layout, search, propose } from '../src/features/family-ui/family.ts'

void test('five generations, distinct nodes and true parent pairs', () => {
  assert.equal(new Set(nodes.map((n) => n.p.id)).size, 31)
  for (const { p, x, y, r } of nodes) {
    assert.equal(p.parents.length, p.id < 16 ? 2 : 0)
    assert.equal(r, 118 * Math.floor(Math.log2(p.id)))
    assert.ok(Math.abs(Math.hypot(x, y) - r) < 1e-6)
    for (const id of p.parents) {
      const parent = person(id)
      assert.ok(parent.born < p.born - 16)
      assert.ok(!parent.died || parent.died > p.born)
      assert.ok(relatives(parent).includes(p))
    }
  }
})
void test('focus paths exclude unrelated families and preserve coordinates', () => {
  assert.deepEqual(
    branch(person(9), 'Нащадки').map((p) => p.id),
    [9, 4, 2, 1],
  )
  assert.deepEqual(
    branch(person(9), 'Предки').map((p) => p.id),
    [9, 18, 19],
  )
  assert.deepEqual(layout(people), nodes)
  assert.equal(search(people, ' ГАННА ')[0]?.id, 5)
})
void test('500 synthetic nodes produce finite geometry', () => {
  const start = performance.now()
  const points = layout(fixture(500))
  assert.equal(points.length, 500)
  assert.ok(points.every(({ x, y, r }) => [x, y, r].every(Number.isFinite)))
  assert.ok(performance.now() - start < 5000)
})
void test('local proposals reject blanks and duplicates without mutation', () => {
  const initial: string[] = []
  const next = propose(initial, ' Сад ')
  assert.deepEqual(initial, [])
  assert.deepEqual(next, ['Сад'])
  assert.equal(propose(next, 'Сад'), next)
  assert.equal(propose(next, '  '), next)
})
