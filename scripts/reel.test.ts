import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ahead, climbing, homeward, reel, voyage, type Box, type Goal, type Spot, type Start } from '../src/features/family-ui/reel.ts'
import { beak, home, placed, rest, type Stance } from '../src/features/family-ui/stance.ts'
import { back, front } from '../src/features/family-ui/wattle.ts'

const edge = { x: 34, y: -8, size: 0.7 }
interface Page {
  name: string
  start: Start
  goal: Goal
  title: Box
  /** The person: their place on the page and the scale of the tree. */
  person: { x: number; y: number; scale: number }
  width: number
}
const pages: Page[] = [
  {
    name: '1280x800',
    start: { home: { x: 819.3, y: 296.2, scale: 0.711 }, edge },
    goal: { place: { x: 73.2, y: 27.6, scale: 0.7 }, floor: 64 },
    title: { left: 25, right: 318, top: 88, bottom: 118 },
    person: { x: 632.5, y: 456, scale: 1 },
    width: 1280,
  },
  {
    name: '390x844',
    start: { home: { x: 185.5, y: 292.1, scale: 0.672 }, edge },
    goal: { place: { x: 50.5, y: 22.4, scale: 0.567 }, floor: 52 },
    title: { left: 16, right: 245, top: 120, bottom: 148 },
    person: { x: 195, y: 370.4, scale: 0.8 },
    width: 390,
  },
]
/** The page changes sooner or later, and the way begins only then. */
const plans = pages.flatMap((page) =>
  [ahead, 560, 600, 660].map((since) => {
    const goal = { ...page.goal, title: page.title }
    const way = voyage(page.start, goal, since)
    return { ...page, label: `${page.name}, ${String(since)} ms`, goal, way, reeled: reel({ start: page.start, goal, voyage: way }) }
  }),
)
const far = ([a, b]: Spot, [c, d]: Spot) => Math.hypot(a - c, b - d)
const inside = ([x, y]: Spot, { left, right, top, bottom }: Box) => x > left && x < right && y > top && y < bottom
function times(from: number, to: number, step = 4) {
  return Array.from({ length: Math.floor((to - from) / step) }, (_, i) => from + i * step)
}
/** The largest change of place and of speed between two moments 4 ms apart. */
function unrest(at: (ms: number) => Spot, moments: number[]) {
  let [jump, jolt] = [0, 0]
  for (const ms of moments) {
    const [a, b, c] = [at(ms - 4), at(ms), at(ms + 4)]
    jump = Math.max(jump, far(a, b))
    jolt = Math.max(jolt, Math.hypot(c[0] - 2 * b[0] + a[0], c[1] - 2 * b[1] + a[1]) / 4)
  }
  return { jump, jolt }
}
const middle = ({ x, y }: Stance): Spot => [x, y]

void test('the swallow moves without a jump, and its speed changes without a jolt', () => {
  for (const { label, way } of plans) {
    const { jump, jolt } = unrest(way.body, times(200, way.leave + 300))
    assert.ok(jump < 6.5, `${label}: ${String(jump)}`)
    assert.ok(jolt < 0.09, `${label}: ${String(jolt)}`)
  }
})
void test('its pose leads over from the climb without a jump', () => {
  for (const { label, way, start } of plans) {
    assert.deepEqual(way.stance(way.since), climbing(start, way.since), label)
    for (const ms of times(170, way.leave + 200)) {
      const [a, b] = [way.stance(ms), way.stance(ms + 4)]
      assert.ok(Math.abs(a.turn - b.turn) < 0.05, `${label}: turn at ${String(ms)}`)
      assert.ok(Math.abs(a.tilt - b.tilt) < 2.6, `${label}: tilt at ${String(ms)} ${String(a.tilt - b.tilt)}`)
      assert.ok(Math.abs(a.size - b.size) < 0.01, `${label}: size at ${String(ms)}`)
    }
  }
})
void test('it is at the sign soon, and one round takes less than a second', () => {
  for (const { label, way, reeled } of plans) {
    const flown = way.reached - 160
    assert.ok(flown > 1050 && flown < 1500, `${label}: ${String(flown)}`)
    assert.ok(way.leave - way.reached > 550 && way.leave - way.reached < 800, label)
    assert.ok(reeled.done - way.reached < 1000, `${label}: ${String(reeled.done - way.reached)}`)
  }
})
void test('the threads begin as the nest in the crown and end exactly as the sign', () => {
  for (const { label, way, reeled, start, goal } of plans) {
    const check = (ms: number, { x, y, scale }: Start['home']) => {
      reeled.draw(ms, way.stance(ms)).forEach((line, i) => {
        const strand = [...back, ...front][i]?.line ?? []
        line.forEach((spot, j) => {
          const [a, b] = strand[j] ?? [NaN, NaN]
          assert.ok(far(spot, [x + a * scale, y + b * scale]) < 1e-6, `${label}: strand ${String(i)}`)
        })
      })
    }
    check(160, start.home)
    check(reeled.done, goal.place)
    assert.equal(reeled.scale(reeled.done), goal.place.scale)
  }
})
void test('every thread follows the way of the swallow', () => {
  for (const { label, way, reeled } of plans) {
    for (const ms of times(700, way.loosen, 40)) {
      const trail = times(430, ms + 1, 2).map(way.body)
      const bird = way.stance(ms)
      const [lead] = reeled.draw(ms, bird)
      assert.ok(far(lead?.at(-1) ?? [0, 0], beak(bird)) < 3.5, `${label}: the beak lets go at ${String(ms)}`)
      for (const line of reeled.draw(ms, bird))
        line.forEach((spot, j) => {
          const behind = ms - 280 * (1 - j / 29)
          // The last of them may still lie on the nest, and the first ones lead to the beak.
          if (behind < 430 + 16 * 15 || j > 12) return
          assert.ok(Math.min(...trail.map((seen) => far(seen, spot))) < 7, `${label}: ${String(ms)}`)
        })
    }
  }
})
void test('no thread jumps or jolts', () => {
  for (const { label, way, reeled } of plans)
    for (const [i, j] of [[0, 0], [0, 29], [7, 15], [15, 0]] as const) {
      const at = (ms: number): Spot => reeled.draw(ms, way.stance(ms))[i]?.[j] ?? [NaN, NaN]
      const { jump, jolt } = unrest(at, times(150, reeled.done + 20, 28))
      assert.ok(jump < 9, `${label}: ${String([i, j, jump])}`)
      assert.ok(jolt < 0.35, `${label}: ${String([i, j, jolt])}`)
    }
})
void test('neither the swallow nor a thread touches the words under the menu', () => {
  for (const { label, way, reeled, title, width } of plans)
    for (const ms of times(160, reeled.done, 12)) {
      const bird = way.stance(ms)
      // From below the sign on it is no longer led by this way.
      if (ms <= way.leave) assert.ok(!inside(middle(bird), title), `${label}: ${String(ms)}`)
      if (ms <= way.leave) assert.ok(bird.x > 8 && bird.x < width - 20 && bird.y > 4, `${label}: out of the window at ${String(ms)}`)
      assert.ok(!reeled.draw(ms, bird).flat().some((spot) => inside(spot, title)), `${label}: thread at ${String(ms)}`)
    }
})
void test('it flies on to its person at the same speed and sits down in complete rest', () => {
  for (const { label, way, title, person, width } of plans) {
    const local = ([x, y]: Spot): Spot => [(x - person.x) / person.scale, (y - person.y) / person.scale]
    const bird = way.stance(way.leave)
    const [x, y] = local([bird.x, bird.y])
    const [a, b] = [way.body(way.leave - 6), way.body(way.leave + 6)]
    const from = { ...bird, x, y, size: bird.size / person.scale }
    const speed: Spot = [(b[0] - a[0]) / 12 / person.scale, (b[1] - a[1]) / 12 / person.scale]
    const by: Spot[] = [[(bird.x + title.right) / 2, way.lane], [title.right + 36, way.lane + 8]]
    const { at, time } = homeward({ from, speed, by: by.map(local) }, home)
    assert.ok(far(middle(at(0)), [x, y]) < 1e-6, label)
    const first = far(middle(at(4)), middle(at(0))) / 4
    assert.ok(Math.abs(first - Math.hypot(...speed)) < 0.06, `${label}: ${String([first, Math.hypot(...speed)])}`)
    assert.deepEqual(at(time), rest(home))
    const { jump, jolt } = unrest((ms) => middle(at(ms)), times(8, time - 4))
    assert.ok(jump < 6.5 && jolt < 0.09, `${label}: ${String([jump, jolt])}`)
    for (const ms of times(0, time, 10)) {
      const seen = placed(at(ms), [0, 0])
      const there: Spot = [person.x + seen[0] * person.scale, person.y + seen[1] * person.scale]
      assert.ok(!inside(there, title) && there[0] < width - 10, `${label}: ${String(ms)} ${String(there)}`)
    }
  }
})
