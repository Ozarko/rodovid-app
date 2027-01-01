import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { Sway } from './sway.ts'
import { fixed, still, taper, type Braid, type Cord, type Pair, type Spot } from './yarn.ts'

// A tree has some fifty thousand points and is sewn anew at every choice, between two frames.
// So nothing here makes an object for a point: numbers go straight into the buffers.

const calm = [0, 0] as const
const layout = { source: 3, goal: 3, lead: 4, dyeA: 3, dyeB: 3, cord: 4, armsA: 4, armsB: 4, seeds: 4, slide: 4 }
type Name = keyof typeof layout
type Cloth = Record<Name, Float32Array>
const tints = new Map<string, Color>()
function tint(color: string) {
  const known = tints.get(color) ?? new Color(color)
  tints.set(color, known)
  return known
}
interface Rows {
  start: number
  count: number
}
/** Where one of `count` even steps falls on a list: after which item, and how far towards the next one. */
function place(length: number, i: number, count: number) {
  return length === count ? i : (i / (count - 1)) * (length - 1)
}
/** One end of a flight: where a cord lies and how it is dyed. A cord has two edges, so every point is written twice. */
function lay(cloth: Cloth, { points, shade, space, color }: Pick<Cord, 'points' | 'shade' | 'space' | 'color'>, { start, count }: Rows, end: 0 | 1) {
  const spots = end ? cloth.goal : cloth.source
  const dyes = end ? cloth.dyeB : cloth.dyeA
  const { r, g, b } = tint(color)
  for (let i = 0; i < count; i++) {
    const at = (start + i * 2) * 3
    const on = place(points.length, i, count)
    const n = Math.min(points.length - 1, Math.floor(on))
    const from = points[n] ?? calm
    const to = points[n + 1] ?? from
    spots[at] = spots[at + 3] = from[0] + (to[0] - from[0]) * (on - n)
    spots[at + 1] = spots[at + 4] = from[1] + (to[1] - from[1]) * (on - n)
    spots[at + 2] = spots[at + 5] = space
    const light = shade ? lightness(shade, i, count) : 1
    dyes[at] = dyes[at + 3] = r * light
    dyes[at + 1] = dyes[at + 4] = g * light
    dyes[at + 2] = dyes[at + 5] = b * light
  }
}
function lightness(shade: number[], i: number, count: number) {
  const on = place(shade.length, i, count)
  const n = Math.min(shade.length - 1, Math.floor(on))
  const from = shade[n] ?? 1
  return from + ((shade[n + 1] ?? from) - from) * (on - n)
}
/** How far the air carries every point of a twig or a leaf. */
function bend(into: Float32Array, arms: Sway['arms'], { start, count }: Rows) {
  for (let i = 0; i < count; i++) {
    const on = place(arms.length, i, count)
    const n = Math.min(arms.length - 1, Math.floor(on))
    const from = arms[n] ?? still
    const to = arms[n + 1] ?? from
    const at = (start + i * 2) * 4
    for (let k = 0; k < 4; k++) {
      const a = from[k] ?? 0
      into[at + k] = into[at + k + 4] = a + ((to[k] ?? 0) - a) * (on - n)
    }
  }
}
/** The same two numbers for every point of a cord. */
function fill(into: Float32Array, { start, count }: Rows, end: 0 | 1, [a, b]: Spot) {
  const last = (start + count * 2) * 4
  for (let at = start * 4 + end * 2; at < last; at += 4) {
    into[at] = a
    into[at + 1] = b
  }
}
/** Only twigs and leaves have anything to write here. The rest stays still. */
function hang(cloth: Cloth, { sway }: Cord, rows: Rows, end: 0 | 1) {
  if (!sway) return
  bend(end ? cloth.armsB : cloth.armsA, sway.arms, rows)
  fill(cloth.seeds, rows, end, sway.seeds)
}
/** Which way a cord runs at each of its points. */
function lead(cloth: Cloth, { start, count }: Rows, end: 0 | 1) {
  const spots = end ? cloth.goal : cloth.source
  for (let i = 0; i < count; i++) {
    const a = (start + Math.max(0, i - 1) * 2) * 3
    const b = (start + Math.min(count - 1, i + 1) * 2) * 3
    const dx = (spots[b] ?? 0) - (spots[a] ?? 0)
    const dy = (spots[b + 1] ?? 0) - (spots[a + 1] ?? 0)
    const length = Math.sqrt(dx * dx + dy * dy)
    if (length <= 1e-6) continue
    const at = (start + i * 2) * 4 + end * 2
    cloth.lead[at] = cloth.lead[at + 4] = dx / length
    cloth.lead[at + 1] = cloth.lead[at + 5] = dy / length
  }
}
/** A furled end has no direction, so it borrows the one of the other end. */
function borrow(way: Float32Array, at: number) {
  const first = !way[at] && !way[at + 1]
  if (!first && (way[at + 2] || way[at + 3])) return
  const [into, from] = first ? [at, at + 2] : [at + 2, at]
  way[into] = way[into + 4] = way[from] ?? 0
  way[into + 1] = way[into + 5] = way[from + 1] ?? 0
}
export const rowsOf = ({ from, to, braid }: Pair) => braid?.loose.length ?? Math.max(2, from.points.length, to.points.length)
/** Puts a point of the screen back where the new cord lives. */
export type Unplace = (point: Spot, space: number) => Spot
interface Work {
  cloth: Cloth
  rows: Rows
  back: Unplace
}
/** Writes a thread that slides from one tree into the other. Only its colour, its width and its bend change on the way. */
function splice({ cloth, rows, back }: Work, { from, to }: Pair, braid: Braid) {
  const { loose, tight, shadeA, shadeB, settled } = braid
  // The lead is taken on the screen, because the two parts of the way live in different spaces.
  lay(cloth, { points: loose, color: from.color, space: fixed }, rows, 0)
  lay(cloth, { points: tight, color: to.color, space: fixed }, rows, 1)
  lead(cloth, rows, 0)
  lead(cloth, rows, 1)
  // The old thread begins its way, and the new one ends it.
  if (shadeA) darken(cloth.dyeA, shadeA, rows, 0)
  if (shadeB) darken(cloth.dyeB, shadeB, rows, rows.count - shadeB.length)
  const home = (points: Spot[], spots: Float32Array) => {
    for (let i = settled; i < rows.count; i++) {
      const at = (rows.start + i * 2) * 3
      const [x, y] = back(points[i] ?? calm, to.space)
      spots[at] = spots[at + 3] = x
      spots[at + 1] = spots[at + 4] = y
      spots[at + 2] = spots[at + 5] = to.space
    }
  }
  home(loose, cloth.source)
  home(tight, cloth.goal)
  mark(cloth.slide, braid, rows, to.space ? 2 : 1)
}
/** The shade of a cord, for the part of the way that begins after `skip` points. Beyond it the last shade goes on. */
function darken(dyes: Float32Array, shade: number[], { start, count }: Rows, skip: number) {
  for (let i = 0; i < count; i++) {
    const light = shade[Math.min(shade.length - 1, Math.max(0, i - skip))] ?? 1
    const at = (start + i * 2) * 3
    for (let k = 0; k < 6; k++) dyes[at + k] = (dyes[at + k] ?? 0) * light
  }
}
/** Tells every point how far along the way it lies and which part of the way is seen in the end. */
function mark(slide: Float32Array, { arc, gone, here }: Braid, { start, count }: Rows, on: number) {
  for (let i = 0; i < count * 2; i++) {
    const at = (start + i) * 4
    slide[at] = arc[i >> 1] ?? 0
    slide[at + 1] = gone
    slide[at + 2] = here
    slide[at + 3] = on
  }
}
/** How much of its width a cord has at one point. On a long way the old bough lies at the start and the new one at the end. */
function left({ tapers, points }: Cord, i: number, count: number, side?: 'start' | 'end') {
  if (!tapers) return 1
  if (!side) return taper(i / (count - 1))
  const at = side === 'start' ? points.length - 1 - i : i - count + points.length
  return taper(at / (points.length - 1))
}
/** Writes one cord into the shared buffers. */
function sew(work: Work, pair: Pair, order: number) {
  const { from, to, braid } = pair
  const { cloth, rows } = work
  if (braid) splice(work, pair, braid)
  else {
    lay(cloth, from, rows, 0)
    lay(cloth, to, rows, 1)
    hang(cloth, from, rows, 0)
    hang(cloth, to, rows, 1)
    lead(cloth, rows, 0)
    lead(cloth, rows, 1)
  }
  const end = (rows.start + rows.count * 2) * 4
  for (let at = rows.start * 4; at < end; at += 8) {
    cloth.cord[at] = -1
    cloth.cord[at + 4] = 1
    const i = at / 8 - rows.start / 2
    cloth.cord[at + 1] = cloth.cord[at + 5] = from.width * left(from, i, rows.count, braid && 'start')
    cloth.cord[at + 2] = cloth.cord[at + 6] = to.width * left(to, i, rows.count, braid && 'end')
    cloth.cord[at + 3] = cloth.cord[at + 7] = order
    borrow(cloth.lead, at)
  }
}
/** All cords in one piece of cloth, so the whole tree is drawn at once. */
export function weave(pairs: Pair[], back: Unplace = (point) => point) {
  const total = pairs.reduce((sum, pair) => sum + rowsOf(pair) * 2, 0)
  const cloth = Object.fromEntries(
    Object.entries(layout).map(([name, size]) => [name, new Float32Array(total * size)]),
  ) as Cloth
  const index = new Uint32Array(Math.max(0, total - pairs.length * 2) * 3)
  let start = 0
  let at = 0
  pairs.forEach((pair, i) => {
    const count = rowsOf(pair)
    sew({ cloth, rows: { start, count }, back }, pair, pair.order ?? i / Math.max(1, pairs.length - 1))
    const next = start + count * 2
    for (let n = start + 2; n < next; n += 2) {
      index[at++] = n - 2
      index[at++] = n - 1
      index[at++] = n
      index[at++] = n
      index[at++] = n - 1
      index[at++] = n + 1
    }
    start = next
  })
  const geometry = new BufferGeometry()
  for (const [name, size] of Object.entries(layout))
    geometry.setAttribute(name, new BufferAttribute(cloth[name as Name], size))
  geometry.setIndex(new BufferAttribute(index, 1))
  return geometry
}
