import assert from 'node:assert/strict'
import test from 'node:test'
import { strandsFrom } from '../src/features/family-ui/chain.ts'
import { ahead, pass } from '../src/features/family-ui/graft.ts'
import { flightTime } from '../src/features/family-ui/pace.ts'
import { trail } from '../src/features/family-ui/trail.ts'
import { backwards, drawnOut, fixed, page, rest, world, type Cord, type Spot } from '../src/features/family-ui/yarn.ts'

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
  const pairs = pass(before, after, (ring) => ring)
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

void test('the threads of the tree follow the portrait and become the frame of its story', () => {
  const line = (key: string, points: Spot[], space: Cord['space']): Cord => ({ key, points, color: '#000', width: 1, space })
  const steps = (from: Spot, to: Spot) =>
    Array.from({ length: 30 }, (_, i): Spot => [from[0] + ((to[0] - from[0]) * i) / 29, from[1] + ((to[1] - from[1]) * i) / 29])
  // The strands of a twisted ring do not quite close, and still it is the ring.
  const open = ring('ring|0', Math.PI, { heart: true, space: page })
  const twisted = { ...open, points: open.points.map(([x, y], i): Spot => [x + i / 20, y]) }
  const before = [ring('one@0', 0, { heart: true }), line('bough|0', steps([0, 100], [0, 400]), world)]
  const after = [
    twisted,
    line('holder|0', steps([-200, -40], [-100, 0]), page),
    line('trunk|0', steps([-200, -40], [-200, 500]), page),
    line('garland|0', steps([-200, 200], [300, 200]), page),
  ]
  const seen = ({ points }: Cord) => points
  const pairs = trail(before, after, { before: seen, after: seen, w: 1000, h: 800 }, (own) => own)
  const tied = pairs.filter(({ braid }) => braid)
  assert.deepEqual(new Set(tied.map(({ to }) => to.key)), new Set(['holder|0', 'trunk|0', 'garland|0']))
  assert.ok(tied.every(({ from }) => from.key === 'bough|0'))
  assert.equal(pairs.filter(({ from, to }) => from.heart ?? to.heart).length, 1)
  // The garland hangs on the trunk, so its thread comes along the trunk and not straight across the words.
  const way = tied.find(({ to }) => to.key === 'garland|0')?.braid?.loose ?? []
  assert.ok(way.some(([x, y]) => x < -195 && y > 60 && y < 120))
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

void test('between the tree and a story only the ring of the portrait travels', () => {
  const line = (key: string, a: Spot, b: Spot, more: Partial<Cord> = {}): Cord => ({ ...ring(key, 0, more), points: [a, b] })
  const before = [
    ring('one@0', 0, { heart: true }),
    line('from', [100, 0], [500, 0]),
    line('towards', [500, 0], [100, 0]),
    line('rail', [0, 0], [50, 0], { space: fixed }),
  ]
  const after = [
    ring('ring|0', Math.PI, { heart: true, space: page }),
    line('trunk', [-150, 0], [-150, 900], { space: page }),
    line('rail', [10, 0], [60, 0], { space: fixed }),
  ]
  const pairs = pass(before, after, (cord) => ({ ...cord, space: fixed }))
  const travels = pairs.filter(({ from, to }) => from.width > 0 && to.width > 0)
  assert.deepEqual(travels.map(({ to }) => to.key).sort(), ['rail', 'ring|0'])
  assert.equal(pairs.find(({ to }) => to.key === 'ring|0')?.order, ahead)
  // Every thread is drawn in towards the portrait, whichever way it was sewn.
  assert.equal(pairs.find(({ from }) => from.key === 'from')?.order, undefined)
  assert.equal(pairs.find(({ from }) => from.key === 'towards')?.order, backwards)
  assert.ok(pairs.some(({ from, to }) => to.key === 'trunk' && from.width < 0))
})

void test('a page without a portrait is left and entered without a ring in the air', () => {
  const pairs = pass([ring('one@0', 0, { heart: true })], [ring('trunk', 0, { space: page })], (cord) => cord)
  assert.equal(pairs.length, 2)
  assert.ok(pairs.every(({ from, to }) => from.width < 0 || to.width < 0))
})

void test('a thread that holds by its end keeps its end', () => {
  const line = ring('a', 0)
  assert.deepEqual(rest(line, 0.5, true).points.at(-1), line.points.at(-1))
  assert.equal(rest(line, 0.5, true).points.length, 21)
})

void test('threads that come to a portrait from both sides go round it and never across the face', () => {
  const half = Math.SQRT1_2 * 100
  const strand = (key: string, [x, y]: Spot, [ax, ay]: Spot): Cord => ({
    ...ring(key, 0),
    points: Array.from({ length: 13 }, (_, i): Spot => [x + ((ax - x) * i) / 12, y + ((ay - y) * i) / 12]),
  })
  const far = { ...ring('two@0', 0), points: ring('', 0).points.map(([x, y]): Spot => [x + 600, y]) }
  const cords = [
    ring('one@0', 0, { heart: true }),
    far,
    strand('pair|0', [half, -half], [600 - half, -half]),
    strand('pair|1', [half, half], [600 - half, half]),
    // The next bough leaves the second portrait above and below it.
    strand('next|0', [600, -100], [1000, -400]),
    strand('next|1', [600, 100], [1000, 400]),
  ]
  const strands = strandsFrom([-100, 0], cords, ({ points }) => points, { deepest: 3, most: 60 })
  assert.deepEqual(strands.map(({ cord }) => cord.key), ['one@0', 'pair|0', 'pair|1', 'next|0', 'next|1'])
  for (const { lead, points } of strands)
    [...lead, ...points].forEach(([x, y], i, way) => {
      const [a, b] = way[i - 1] ?? [x, y]
      for (const middle of [0, 600]) assert.ok(Math.hypot((x + a) / 2 - middle, (y + b) / 2) > 69, `${String(x)},${String(y)}`)
    })
})
