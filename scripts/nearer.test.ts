import assert from 'node:assert/strict'
import test from 'node:test'
import { graphOf } from '../src/features/family-ui/graph.ts'
import { kinFrame } from '../src/features/family-ui/kinframe.ts'
import { layout } from '../src/features/family-ui/layout.ts'
import { line, named } from '../src/features/family-ui/names.ts'
import { called, found } from '../src/features/family-ui/search.ts'

const one = (id: string, display_name: string) => ({ id, display_name })
const people = [
  one('wife', 'Олена Вигадана'),
  one('man', 'Іван Зразковський'),
  one('boy', 'Петро Зразковський'),
  one('girl', 'Марія Зразковська'),
  one('mother', 'Ганна Приклад'),
  one('father', 'Степан Вигаданий'),
]
const graph = graphOf(people, [
  { family_id: 'f', person_id: 'man', role: 'husband' },
  { family_id: 'f', person_id: 'wife', role: 'wife' },
  { family_id: 'f', person_id: 'boy', role: 'child' },
  { family_id: 'f', person_id: 'girl', role: 'child' },
  { family_id: 'g', person_id: 'father', role: 'husband' },
  { family_id: 'g', person_id: 'mother', role: 'wife' },
  { family_id: 'g', person_id: 'wife', role: 'child' },
])
const all = [...graph.values()]
const node = (id: string) => {
  const person = graph.get(id)
  assert.ok(person)
  return person
}
const ids = (term: string) => found(graph, all, term).map(({ id }) => id)

void test('a wife is found by the surname of her husband, in either form and order', () => {
  assert.deepEqual(ids('Олена Зразковська'), ['wife'])
  assert.deepEqual(ids('зразковський олена'), ['wife'])
  assert.deepEqual(ids('Олена Вигадана'), ['wife'])
})
void test('those who were born with a surname come before those who married into it', () => {
  assert.deepEqual(ids('Зразковськ'), ['man', 'girl', 'boy', 'wife'])
})
void test('a row tells the married surname, and only where there is another one', () => {
  assert.equal(called(graph, node('wife')), 'Олена Вигадана, у шлюбі Зразковська')
  assert.equal(called(graph, node('man')), 'Іван Зразковський')
  // Her own surname is the same as his, only in the other form.
  assert.equal(called(graph, node('mother')), 'Ганна Приклад, у шлюбі Вигадана')
  assert.equal(called(graph, node('girl')), 'Марія Зразковська')
})
void test('a husband is not given the surname of his wife', () => {
  assert.deepEqual(ids('Іван Вигадана'), [])
})

const size = { w: 390, h: 844 }
const room = { top: 156, bottom: 120 }
void test('a phone opens on the closest family, clear of the header and the buttons', () => {
  const { points } = layout(graph, node('wife'))
  const { k, x, y } = kinFrame(points, node('wife'), size, room)
  for (const point of points) {
    const [left, top] = [(point.x - x) * k + size.w / 2, (point.y - y) * k + size.h / 2]
    assert.ok(left > 20 && left < size.w - 20, point.p.display_name)
    assert.ok(top > room.top && top < size.h - room.bottom, point.p.display_name)
  }
})
void test('relatives who stand too far are left out, and the chosen person never is', () => {
  const { points } = layout(graph, node('wife'))
  const wide = points.map((point) => (point.p.id === 'father' ? { ...point, x: 5000 } : point))
  const { k, x } = kinFrame(wide, node('wife'), size, room)
  assert.ok(k >= 0.3)
  assert.ok(Math.abs(x * k) < size.w / 2)
})
void test('from afar names never lie on one another and stay on the screen', () => {
  const { points } = layout(graph, node('wife'))
  const camera = { k: 0.1, x: 0, y: 0 }
  const width = (text: string) => text.length * 7
  const shown = named(points, node('wife'), camera, { ...size, room, width })
  assert.ok(shown.has('wife'))
  const boxes = [...shown].map(([id, shift]) => {
    const point = points.find(({ p }) => p.id === id)
    assert.ok(point)
    const half = width(point.p.display_name) / 2
    const middle = point.x * camera.k + shift
    assert.ok(middle - half >= -size.w / 2 && middle + half <= size.w / 2)
    const bottom = point.y * camera.k
    return { left: middle - half, right: middle + half, top: bottom - line, bottom }
  })
  boxes.forEach((a, i) => {
    boxes.slice(i + 1).forEach((b) => {
      assert.ok(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)
    })
  })
})
void test('the chosen name steps aside for the partner', () => {
  const at = (id: string, x: number) => ({ p: node(id), x, y: 0, generation: 0, near: true })
  const width = (text: string, chosen: boolean) => text.length * (chosen ? 9 : 8)
  const shown = named([at('wife', 0), at('man', -300)], node('wife'), { k: 0.33, x: -50, y: 0 }, { ...size, room, width })
  assert.ok(shown.has('man'))
  assert.ok((shown.get('wife') ?? 0) > 0)
})
