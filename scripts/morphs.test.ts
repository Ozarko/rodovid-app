import assert from 'node:assert/strict'
import test from 'node:test'
import { ahead, match } from '../src/features/family-ui/graft.ts'
import { flightTime } from '../src/features/family-ui/pace.ts'
import { drawnOut, fixed, page, rest, world, type Cord, type Spot } from '../src/features/family-ui/yarn.ts'

const ring = (key: string, start: number, more: Partial<Cord> = {}): Cord => ({
  key,
  points: Array.from({ length: 41 }, (_, i): Spot => {
    const a = start + (i / 40) * Math.PI * 2
    return [100 * Math.cos(a), 100 * Math.sin(a)]
  }),
  color: '#000',
  width: 1,
  space: world,
  ...more,
})

void test('the ring of a portrait becomes the ring of the story and stays round on the way', () => {
  const before = [ring('other@0', 0), ring('one@0', 0, { heart: true, space: fixed })]
  const after = [ring('trunk', 0, { space: page }), ring('ring|0', Math.PI, { heart: true, space: page })]
  const pairs = match(before, after, true)
  const own = pairs.find(({ to }) => to.key === 'ring|0')
  assert.equal(own?.from.key, 'one@0')
  assert.ok(own)
  assert.equal(own.order, ahead)
  // Halfway between two circles that begin on opposite sides there would be only a point.
  own.from.points.forEach(([x, y], i) => {
    const [a, b] = own.to.points[i] ?? [0, 0]
    assert.ok(Math.hypot((x + a) / 2, (y + b) / 2) > 98)
  })
  assert.ok(pairs.filter(({ to }) => to.key !== 'ring|0').every(({ from }) => from.key !== 'one@0'))
})

void test('a thread that is caught while it is drawn out goes on from what is left of it', () => {
  const line: Cord = { ...ring('a', 0), shade: Array.from({ length: 41 }, () => 1) }
  const half = rest(line, 0.5)
  assert.equal(half.points.length, 21)
  assert.equal(half.shade?.length, 21)
  assert.deepEqual(half.points[0], line.points[0])
  assert.equal(rest(line, 0).points.length, 2)
  assert.deepEqual(drawnOut(line).points, line.points)
})

void test('a longer way takes more time, but never makes anyone wait', () => {
  assert.equal(flightTime(0, 0), 800)
  assert.ok(flightTime(330, 0) > flightTime(100, 0))
  assert.equal(flightTime(9000, 9000), 1300)
})
