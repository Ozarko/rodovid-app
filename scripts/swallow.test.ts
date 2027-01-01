import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  acts,
  asleep,
  choose,
  dozing,
  pause,
  perform,
  range,
  walk,
  type Idea,
  type Motion,
} from '../src/features/family-ui/perching.ts'
import { home, placed, rest, strand, type Seat, type Side, type Stance } from '../src/features/family-ui/stance.ts'
import { cares, other, outing, stops, type Errand } from '../src/features/family-ui/errands.ts'
import { radius } from '../src/features/family-ui/layout.ts'
import { arrival, crossing, passage, swoop } from '../src/features/family-ui/swoop.ts'

const sides: Side[] = [1, -1]
const flights = ['cross', 'under', 'loop'] as const
const [low, high] = range
const seats = sides.flatMap((side) => [low, home.angle, high].map((angle): Seat => ({ side, angle })))
/** Every movement that begins by itself, from every place where it may begin. */
const idle: [string, Seat, Motion][] = seats.flatMap((seat) => [
  ...Object.entries(acts).map(([name, act]): [string, Seat, Motion] => [name, seat, perform(act, seat)]),
  ...flights.map((name): [string, Seat, Motion] => [name, seat, swoop(name, seat)]),
  ...[low, high].map((to): [string, Seat, Motion] => ['walk', seat, walk(seat, to)]),
])
const moments = ({ time, at }: Motion, step = 1000 / 60) =>
  Array.from({ length: Math.ceil(time / step) + 1 }, (_, i) => at(Math.min(time, i * step)))
/** The outermost points of the bird: beak, crown, both ends of the tail and the tips of both wings. */
function outline(now: Stance) {
  const a = (-66 * now.lift * Math.PI) / 180
  const wing = (x: number, y: number) => {
    const long = y * (1 + 0.35 * Math.abs(now.lift))
    return [x * Math.cos(a) - long * Math.sin(a), x * Math.sin(a) + long * Math.cos(a)] as const
  }
  const parts = [[-27, -6], [-15, -15], [52, -13], [53, 11], [8, -48 * 0.8 * now.lift], wing(37, 2), wing(11, -9)] as const
  return parts.map((part) => placed(now, part))
}
const steady = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

void test('the swallow sits where it always sat', () => {
  const { x, y, turn } = rest(home)
  const above = Math.hypot(x, y) - radius
  assert.ok(above > 4 && above < 14, `${String(above)} away from the portrait`)
  assert.equal(turn, 1)
  assert.equal(rest({ ...home, side: -1 }).x, -x)
})
void test('every movement ends in complete rest', () => {
  for (const [name, , motion] of idle) assert.deepEqual(motion.at(motion.time), rest(motion.seat), name)
  const landing = arrival({ ...rest(home), x: 500, y: -300 })
  assert.deepEqual(landing.at(landing.time), rest(home))
})
void test('nothing jumps between two frames', () => {
  for (const [name, , motion] of idle) {
    const all = moments(motion)
    all.forEach((now, i) => {
      const before = all[i - 1]
      if (!before) return
      assert.ok(Math.hypot(now.x - before.x, now.y - before.y) < 9, `${name} moves too far`)
      assert.ok(Math.abs(now.turn - before.turn) < 0.45, `${name} turns too fast`)
      assert.ok(Math.abs(now.tilt - before.tilt) < 9, `${name} tips over`)
    })
  }
})
void test('it stays below the name, the years and the link', () => {
  for (const [name, { side, angle }, motion] of idle)
    for (const now of moments(motion))
      for (const [x, y] of outline(now))
        assert.ok(y > -radius - 16 || Math.abs(x) > 160, `${name} from ${String(side)}/${String(angle)} reaches ${String(y)}`)
})
void test('a flight starts exactly where the bird is', () => {
  const air = { ...rest(home), x: -31, y: 77, lift: 0.6, turn: -0.4 }
  for (const seat of seats) {
    const { x, y } = passage(air, seat).at(0)
    assert.ok(Math.hypot(x - air.x, y - air.y) < 0.01)
  }
  for (const name of flights) {
    const { x, y } = swoop(name, home).at(0)
    assert.ok(Math.hypot(x - rest(home).x, y - rest(home).y) < 0.01)
  }
})
void test('a flight to another person is calm: no frame skips a large part of the way', () => {
  for (const [dx, dy] of [[190, 0], [-190, 0], [110, 330], [-300, -330], [1500, 660]] as const) {
    const air = { ...rest(home), x: dx, y: dy }
    const motion = passage(air, home, 2000)
    const all = moments(motion)
    const steps = all.slice(1).map((now, i) => Math.hypot(now.x - (all[i]?.x ?? 0), now.y - (all[i]?.y ?? 0)))
    assert.ok(Math.max(...steps) < Math.hypot(dx, dy) * 0.045 + 3, `${String(dx)}/${String(dy)}: ${String(Math.max(...steps))}`)
    assert.deepEqual(motion.at(motion.time), rest(home))
  }
})
void test('it changes sides only when it flies across', () => {
  assert.equal(swoop('cross', home).seat.side, -1)
  assert.equal(swoop('under', { ...home, side: -1 }).seat.side, 1)
  assert.equal(swoop('loop', home).seat.side, 1)
})
void test('it never does the same twice in a row and flies only when rested', () => {
  const random = steady(7)
  let last: Idea | undefined
  const met = new Set<Idea>()
  for (let i = 0; i < 3000; i++) {
    const rested = i % 5 === 0
    const idea = choose({ last, night: false, rested }, random)
    assert.notEqual(idea, last)
    if (!rested) assert.ok(!(flights as readonly Idea[]).includes(idea))
    met.add(idea)
    last = idea
  }
  assert.equal(met.size, 13)
  assert.deepEqual(new Set(Array.from({ length: 50 }, () => choose({ night: true, rested: true }, random))), new Set(['ruffle', 'peep']))
})
void test('pauses are three to nine seconds by day and much longer at night', () => {
  assert.equal(pause(false, () => 0), 3000)
  assert.equal(pause(false, () => 1), 9000)
  assert.ok(pause(true, () => 0) > 9000)
  assert.deepEqual([21, 22, 0, 5, 6, 12].map(asleep), [false, true, true, true, false, false])
})
void test('one breath returns to its beginning', () => {
  assert.deepEqual(dozing(home, 5000), dozing(home, 0))
  assert.ok(dozing(home, 2500).puff > dozing(home, 0).puff)
})
void test('the loose thread lies on the ring until the beak lifts it', () => {
  const calm = rest(home)
  const lying = strand(calm, home)
  assert.equal(strand({ ...calm, tilt: 15, nod: 20 }, home), lying)
  assert.notEqual(strand({ ...calm, tilt: 15, nod: 20, pull: 1 }, home), lying)
})

void test('it follows its person to another page and sits down smaller beside a large portrait', () => {
  const seat: Seat = { side: -1, angle: home.angle, scale: 0.6 }
  const from: Stance = { ...rest(home), x: 175, y: 63, size: 0.33 }
  const flight = crossing(from, rest(seat), { time: 1600 })
  const [begin, end] = [flight.at(0), flight.at(flight.time)]
  assert.ok(Math.hypot(begin.x - from.x, begin.y - from.y) < 1)
  assert.deepEqual(end, rest(seat))
  // It stands on the same thread, whatever its size.
  const foot = ({ y, size }: Stance) => y + (12 * size) / rest(home).size
  assert.ok(Math.abs(foot(end) - foot(rest(home))) < 1e-9)
  // Out of the height it passes over the name above the portrait, not through it.
  const down = crossing({ ...rest(home), x: -418, y: -246 }, rest(home), { time: 1600 })
  for (let ms = 0; ms <= down.time; ms += 16) {
    const { x, y } = down.at(ms)
    assert.ok(Math.abs(x) > 1.6 * radius || y < -radius - 78 || y > -radius - 12, `${String(x)} ${String(y)}`)
  }
})
const errands = [...Object.keys(cares), ...Object.keys(stops)] as Errand[]
void test('it flies to the nest or to another picture, stays a while and comes back to its place', () => {
  const spots = [{ x: -640, y: -380, size: 0.5 }, { x: -130, y: -420, size: 0.3 }, { x: 90, y: -900, size: 0.9 }, { x: 60, y: 300, size: 0.4 }]
  for (const seat of seats)
    for (const [n, spot] of spots.entries())
      for (const errand of errands) {
        const there = { ...spot, turn: n % 2 ? -1 : 1 }
        const motion = outing(seat, there, errand)
        assert.deepEqual(motion.at(motion.time), rest(seat))
        assert.ok(Math.hypot(motion.at(0).x - rest(seat).x, motion.at(0).y - rest(seat).y) < 0.5)
        const all = moments(motion)
        const stay = all.filter(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) < 6)
        assert.ok(stay.length > 200, `${errand} lasts for some seconds`)
        const far = Math.hypot(spot.x - rest(seat).x, spot.y - rest(seat).y)
        all.slice(1).forEach((now, i) => {
          const before = all[i] ?? now
          assert.ok(Math.hypot(now.x - before.x, now.y - before.y) < Math.max(9, far * 0.035), `${errand}: no jump on the way`)
        })
      }
})
void test('between two pages it rises before it crosses, and never above the window', () => {
  const from = { ...rest(home), x: 250, y: 100, size: 0.3 }
  const end = rest({ ...home, side: -1, scale: 0.6 })
  const { time, at } = crossing(from, end, { ceiling: -60, time: 1600 })
  assert.deepEqual(at(time), end)
  const all = Array.from({ length: 101 }, (_, i) => at((time * i) / 100))
  assert.ok(Math.min(...all.map(({ y }) => y)) > -64)
  const early = all[25] ?? end
  assert.ok(from.y - early.y > 0.5 * Math.abs(early.x - from.x) * 0.5, 'up first')
})
void test('it goes only where there is room, by day and after a rest, and does not repeat itself', () => {
  const random = steady(11)
  const ideas = (mood: Parameters<typeof choose>[0]) => new Set(Array.from({ length: 800 }, () => choose(mood, random)))
  const open = ['visit', 'roam'] as const
  const day = ideas({ night: false, rested: true, open })
  assert.ok(day.has('visit') && day.has('roam') && day.has('peck'))
  assert.ok(!ideas({ night: false, rested: true, open: ['roam'] }).has('visit'))
  assert.ok(!ideas({ night: false, rested: false, open }).has('visit'))
  assert.ok(!ideas({ night: true, rested: true, open, eager: true }).has('visit'))
  assert.deepEqual(ideas({ night: false, rested: true, open, eager: true }), new Set(open))
  assert.ok(ideas({ night: false, rested: true, eager: true }).has('peck'), 'nowhere to go')
  for (let i = 0; i < 200; i++) assert.notEqual(other(['feed', 'tidy', 'watch'], 'tidy', random), 'tidy')
})
