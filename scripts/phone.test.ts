import assert from 'node:assert/strict'
import test from 'node:test'
import type { Point } from '../src/features/family-ui/layout.ts'
import { aroundChosen, inReach } from '../src/features/family-ui/onscreen.ts'
import { taken } from '../src/features/family-ui/rooms.ts'

const person = (id: string, x: number, y: number) => ({ p: { id }, x, y, near: true, generation: 1 }) as unknown as Point
const names = (points: Point[]) => points.map(({ p }) => p.id).join()

void test('a phone draws only the people close to the chosen one', () => {
  const around = aroundChosen(390, 844)
  const family = [person('me', 0, 0), person('mother', 200, 300), person('far', 3000, 0), person('deep', 0, 4000)]
  assert.equal(names(inReach(family, { box: around, from: 'me' }, around)), 'me,mother')
})
void test('when another person is chosen, those around the last one stay until the camera has left', () => {
  const around = aroundChosen(390, 844)
  // The family is measured from the new person now, and the last one stands at -3000.
  const family = [person('new', 0, 0), person('last', -3000, 0), person('cousin', -3100, 200), person('far', 6000, 0)]
  assert.equal(names(inReach(family, { box: around, from: 'last' }, around)), 'new,last,cousin')
})
void test('from afar the whole line is there', () => {
  const family = [person('me', 0, 0), person('far', 9000, 0)]
  assert.equal(names(inReach(family, { box: undefined, from: 'me' }, aroundChosen(390, 844))), 'me,far')
})
void test('twigs keep clear of every face and name, also across the cells of the plan', () => {
  const people = [person('a', 255, 255), person('b', -700, 1030)]
  const busy = taken(people)
  for (const { x, y } of people) {
    assert.ok(busy([x, y]))
    assert.ok(busy([x + 59, y]))
    assert.ok(busy([x - 80, y - 100]))
    assert.ok(!busy([x + 90, y]))
    assert.ok(!busy([x, y - 120]))
  }
})
