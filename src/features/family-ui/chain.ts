import type { Cord, Spot } from './yarn.ts'

/** A cord as it is seen on the screen, turned so that it begins where a thread enters it. */
export interface Strand {
  cord: Cord
  points: Spot[]
  shade?: number[] | undefined
  /** What the thread runs along before it comes to its own place. */
  lead: Spot[]
  /** How many boughs lie between it and the chosen person. */
  depth: number
}
interface Stem {
  line: Spot[]
  lead: Spot[]
  depth: number
}
const stemOf = ({ key }: Cord) => key.split('|')[0] ?? key
/** The square of a distance. The page waits for all of this, and a root for every pair of points takes too long. */
const apart = (a: Spot, b: Spot) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2
const last = (points: Spot[]): Spot => points.at(-1) ?? [0, 0]
const first = (points: Spot[]): Spot => points[0] ?? [0, 0]
const closed = (points: Spot[], gap = 1) => points.length > 8 && apart(first(points), last(points)) < gap ** 2
/** The strands of a twisted ring end a little beside the place where they begin. */
const twisted = 8

/** The nearest point of a line: which one it is and how far away. */
function nearest(points: Spot[], to: Spot, step = 1) {
  let [at, far] = [0, Infinity]
  for (let i = 0; i < points.length; i += step) {
    const off = apart(points[i] ?? to, to)
    if (off < far) [at, far] = [i, off]
  }
  return { at, far }
}
/** Turns a line, or a ring, until it begins as close to a point as it can. */
function facing(cord: Cord, points: Spot[], to: Spot) {
  const { shade } = cord
  if (closed(points)) {
    const { at } = nearest(points, to)
    const open = points.slice(0, -1)
    const turned = [...open.slice(at), ...open.slice(0, at)]
    return { points: [...turned, first(turned)], shade }
  }
  if (apart(first(points), to) <= apart(last(points), to)) return { points, shade }
  return { points: [...points].reverse(), shade: shade && [...shade].reverse() }
}
/** The middle of a ring. Its last point is its first one again. */
export function center(ring: Spot[]): Spot {
  const open = closed(ring) ? ring.slice(1) : ring
  const mean = (axis: 0 | 1) => open.reduce((sum, point) => sum + point[axis], 0) / Math.max(1, open.length)
  return [mean(0), mean(1)]
}
/** Every third point and the last one are enough for a way that a thread only passes. */
const thinned = (points: Spot[]) => points.filter((_, i) => i % 3 === 0 || i === points.length - 1)

/** Along the ring of the portrait, by the shorter side, to the bough that leaves it. */
function around(ring: Spot[], from: Spot, to: Spot): Spot[] {
  const [x, y] = center(ring)
  const radius = Math.sqrt(apart(first(ring), [x, y]))
  const angle = ([a, b]: Spot) => Math.atan2(b - y, a - x)
  const begin = angle(from)
  const turn = Math.atan2(Math.sin(angle(to) - begin), Math.cos(angle(to) - begin))
  return Array.from({ length: 9 }, (_, i): Spot => {
    const a = begin + (turn * i) / 8
    return [x + Math.cos(a) * radius, y + Math.sin(a) * radius]
  })
}
interface Loose {
  key: string
  line: Spot[]
  far: number
  from: Stem
  at: number
  back: boolean
}
/** Notes how close a new bough comes to one that has not found its place yet. */
function meet(one: Loose, stem: Stem) {
  for (const back of [false, true]) {
    const { at, far } = nearest(stem.line, back ? last(one.line) : first(one.line), 3)
    if (far < one.far - 0.5) Object.assign(one, { far, at, from: stem, back })
  }
}
/** Finds for every bough the one it grows from, beginning with the ring of the chosen person. */
function grown(lines: Map<string, Spot[]>, heart: Spot[], hub: Spot, { deepest, most, bare }: Reach) {
  const stems = new Map<string, Stem>()
  const core: Stem = { line: heart, lead: [], depth: 0 }
  const gap = apart(first(heart), center(heart))
  const open = [...lines].map(([key, line]): Loose => ({ key, line, far: Infinity, from: core, at: 0, back: false }))
  let newest = core
  while (open.length && stems.size < most) {
    // What hangs on the last of them would lie too deep.
    if (newest.depth < deepest) for (const one of open) meet(one, newest)
    const closest = open.reduce((a, b, i) => (b.far < (open[a]?.far ?? Infinity) ? i : a), 0)
    const [best] = open.splice(closest, 1)
    // Whoever is left does not touch any of these. They belong to somebody who lies deeper.
    if (!best || best.far > gap) break
    const { key, from: parent } = best
    const line = best.back ? [...best.line].reverse() : best.line
    const lead =
      parent === core ? (bare ? [] : around(heart, hub, first(line))) : [...parent.lead, ...thinned(parent.line.slice(0, best.at + 1))]
    newest = { line, lead, depth: parent.depth + 1 }
    stems.set(key, newest)
  }
  return stems
}
interface Reach {
  deepest: number
  most: number
  /** The ring flies away with its portrait, so no thread runs along it. */
  bare?: boolean
}
/** How the threads of one tree are reached from a point outside it. Those that lie too deep are left out. */
export function strandsFrom(hub: Spot, cords: Cord[], seen: (cord: Cord) => Spot[], reach: Reach): Strand[] {
  const lines = cords.map((cord) => ({ cord, points: seen(cord) }))
  const heart = lines.find(({ cord, points }) => cord.heart && closed(points, twisted))
  // Everything in the first tree begins at the neck of its trunk, and that is the only way out of it.
  const own = ({ cord, points }: (typeof lines)[number]) =>
    /^(crown|ground)/.test(cord.key) ? { points, shade: cord.shade } : facing(cord, points, hub)
  if (!heart) return lines.map((one) => ({ cord: one.cord, ...own(one), lead: [], depth: 0 }))
  const known = new Map<string, Spot[]>()
  for (const { cord, points } of lines) if (!cord.heart && !known.has(stemOf(cord))) known.set(stemOf(cord), points)
  const stems = grown(known, heart.points, hub, reach)
  return lines.flatMap(({ cord, points }): Strand[] => {
    if (cord.heart) return [{ cord, ...facing(cord, points, hub), lead: [], depth: 0 }]
    const stem = stems.get(stemOf(cord))
    return stem ? [{ cord, ...facing(cord, points, first(stem.line)), lead: stem.lead, depth: stem.depth }] : []
  })
}
