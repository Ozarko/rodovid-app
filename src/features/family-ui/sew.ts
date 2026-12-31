import { BufferAttribute, BufferGeometry, Color } from 'three'
import type { Sway } from './sway.ts'
import { still, type Cord, type Pair, type Spot } from './yarn.ts'

// A tree has some fifty thousand points and is sewn anew at every choice, between two frames.
// So nothing here makes an object for a point: numbers go straight into the buffers.

/** A seed that tells the shader that this end is only a point on a bough. */
const budding = [-1, 0] as const
const calm = [0, 0] as const
const layout = { source: 3, goal: 3, lead: 4, dyeA: 3, dyeB: 3, cord: 4, armsA: 4, armsB: 4, seeds: 4 }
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
function lay(cloth: Cloth, { points, shade, space, color }: Cord, { start, count }: Rows, end: 0 | 1) {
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
/** Only twigs, leaves and buds have anything to write here. The rest stays still. */
function hang(cloth: Cloth, { sway, bud }: Cord, rows: Rows, end: 0 | 1) {
  const into = end ? cloth.armsB : cloth.armsA
  if (bud) {
    fill(into, rows, 0, bud)
    fill(cloth.seeds, rows, end, budding)
  } else if (sway) {
    bend(into, sway.arms, rows)
    fill(cloth.seeds, rows, end, sway.seeds)
  }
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
const rowsOf = ({ from, to }: Pair) => Math.max(2, from.points.length, to.points.length)
/** Writes one cord into the shared buffers. */
function sew(cloth: Cloth, { from, to }: Pair, order: number, rows: Rows) {
  lay(cloth, from, rows, 0)
  lay(cloth, to, rows, 1)
  hang(cloth, from, rows, 0)
  hang(cloth, to, rows, 1)
  lead(cloth, rows, 0)
  lead(cloth, rows, 1)
  const end = (rows.start + rows.count * 2) * 4
  for (let at = rows.start * 4; at < end; at += 8) {
    cloth.cord[at] = -1
    cloth.cord[at + 4] = 1
    cloth.cord[at + 1] = cloth.cord[at + 5] = from.width
    cloth.cord[at + 2] = cloth.cord[at + 6] = to.width
    cloth.cord[at + 3] = cloth.cord[at + 7] = order
    borrow(cloth.lead, at)
  }
}
/** All cords in one piece of cloth, so the whole tree is drawn at once. */
export function weave(pairs: Pair[]) {
  const total = pairs.reduce((sum, pair) => sum + rowsOf(pair) * 2, 0)
  const cloth = Object.fromEntries(
    Object.entries(layout).map(([name, size]) => [name, new Float32Array(total * size)]),
  ) as Cloth
  const index = new Uint32Array(Math.max(0, total - pairs.length * 2) * 3)
  let start = 0
  let at = 0
  pairs.forEach((pair, i) => {
    const count = rowsOf(pair)
    sew(cloth, pair, pair.order ?? i / Math.max(1, pairs.length - 1), { start, count })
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
