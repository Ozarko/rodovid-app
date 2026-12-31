import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  closest,
  cutOf,
  dragged,
  held,
  moved,
  placed,
  startOf,
  zoomed,
  type Crop,
  type Size,
} from '../src/features/family-ui/crop.ts'

const portrait = { width: 1200, height: 1600 }
const landscape = { width: 3000, height: 2000 }
const sizes: Size[] = [
  portrait,
  landscape,
  { width: 640, height: 640 },
  { width: 90, height: 70 },
  { width: 6000, height: 400 },
]
const centre: Crop = { x: 0.5, y: 0.5, zoom: 1 }
const tag = (id: string | null, x: number | null, y: number | null) => ({ id, x, y })
const near = (a: number, b: number) => {
  assert.ok(Math.abs(a - b) < 1e-9, `${String(a)} is not ${String(b)}`)
}
function covers(size: Size, crop: Crop) {
  const { width, height, left, top } = placed(size, crop)
  const least = 1e-9
  assert.ok(left <= least && top <= least, 'a gap at the left or at the top')
  assert.ok(left + width >= 100 - least && top + height >= 100 - least, 'a gap at the right or at the bottom')
  const cut = cutOf(size, crop)
  assert.ok(cut.x >= 0 && cut.y >= 0, 'cut starts outside')
  assert.ok(cut.x + cut.side <= size.width && cut.y + cut.side <= size.height, 'cut ends outside')
  assert.ok([cut.x, cut.y, cut.side, cut.out].every(Number.isInteger), 'not whole pixels')
}

void test('the picture covers the frame whatever the hand does', () => {
  const places = [-9, -0.3, 0, 0.4, 9].flatMap((x) => [-9, 0, 0.2, 9].map((y) => ({ x, y })))
  for (const size of sizes)
    for (const at of places) {
      covers(size, moved(size, centre, at))
      covers(size, dragged(size, centre, [centre, { x: 0.1, y: 0 }], [at, { x: 0.2, y: 0.4 }]))
      for (const zoom of [0.1, 1, 1.7, 50]) covers(size, held(size, { ...at, zoom }))
    }
})
void test('the picture covers the frame at any zoom', () => {
  for (const size of sizes)
    for (const zoom of [0.1, 1, 1.7, 50]) covers(size, zoomed(size, centre, zoom, { x: 0.5, y: -0.5 }))
})
void test('dragging stops at the edges', () => {
  const right = moved(landscape, centre, { x: 10, y: 0 })
  near(placed(landscape, right).left, 0)
  const left = moved(landscape, centre, { x: -10, y: 0 })
  const { left: start, width } = placed(landscape, left)
  near(start + width, 100)
  // Farthest away, a picture moves only along its longer side.
  assert.deepEqual(moved(landscape, centre, { x: 0, y: 3 }), centre)
  assert.deepEqual(moved(portrait, centre, { x: 3, y: 0 }), centre)
  assert.ok(moved(portrait, centre, { x: 0, y: 0.1 }).y < 0.5)
})
void test('the picture moves as far as the hand', () => {
  const crop = { ...centre, zoom: 2 }
  const before = placed(landscape, crop)
  const after = placed(landscape, dragged(landscape, crop, [{ x: 0.1, y: 0.1 }], [{ x: 0.3, y: 0 }]))
  near(after.left - before.left, 20)
  near(after.top - before.top, -10)
  near(after.width, before.width)
})
void test('two fingers bring the picture closer around the place between them', () => {
  const crop = { ...centre, zoom: 2 }
  const next = dragged(
    landscape,
    crop,
    [
      { x: 0.1, y: 0 },
      { x: 0.3, y: 0 },
    ],
    [
      { x: 0, y: 0 },
      { x: 0.4, y: 0 },
    ],
  )
  near(next.zoom, 4)
  const under = (one: Crop) => one.x + (0.2 * 2000) / one.zoom / 3000
  near(under(next), under(crop))
})
void test('zoom stays between the whole picture and a readable face', () => {
  near(zoomed(portrait, centre, 0.2).zoom, 1)
  near(zoomed(portrait, centre, 99).zoom, closest(portrait))
  near(closest({ width: 90, height: 70 }), 1)
  near(closest({ width: 9000, height: 9000 }), 8)
})
void test('begins at the face of the person', () => {
  const people = [tag('other', 0.2, 0.5), tag('me', 0.6, 0.4), tag(null, null, null)]
  assert.deepEqual(startOf(landscape, 'me', people), { x: 0.6, y: 0.4, zoom: 2.5 })
  const corner = startOf(landscape, 'me', [tag('me', 0.99, 0.01)])
  covers(landscape, corner)
  const { left, top, width } = placed(landscape, corner)
  near(left + width, 100)
  near(top, 0)
})
void test('without a face begins slightly above the middle', () => {
  const plain = { x: 0.5, y: 0.42, zoom: 1 }
  assert.deepEqual(startOf(portrait, 'me'), plain)
  assert.deepEqual(startOf(portrait, 'me', [tag('me', null, null), tag('other', 0.1, 0.1)]), plain)
  assert.deepEqual(startOf(landscape, 'me'), centre)
})
void test('a portrait is at most 800 pixels wide and never larger than its source', () => {
  assert.deepEqual(cutOf(landscape, centre), { x: 500, y: 0, side: 2000, out: 800 })
  assert.deepEqual(cutOf(portrait, { x: 0, y: 1, zoom: 4 }), { x: 0, y: 1300, side: 300, out: 300 })
  for (const size of sizes)
    for (const zoom of [1, 2, 8]) {
      const { side, out } = cutOf(size, { ...centre, zoom })
      assert.ok(out <= side && out <= 800)
    }
})
