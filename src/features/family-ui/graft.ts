import { backwards, drawnOut, furled, world, type Cord, type Pair, type Spot } from './yarn.ts'

const nothing: Cord = { key: '', points: [[0, 0]], color: '#000', width: 0, space: world }
const pick = (cords: Cord[], i: number, count: number) => cords[Math.floor((i * cords.length) / count)] ?? nothing
const tip = ({ points }: Cord) => points.at(-1) ?? [0, 0]
const across = (a: Cord, b: Cord) => tip(a)[0] - tip(b)[0] || tip(a)[1] - tip(b)[1]

/** Boughs lead to boughs from left to right. The middle leaves first and the sides follow. */
function mate(before: Cord[], after: Cord[]): Pair[] {
  if (!before.length) return after.map((to) => ({ from: furled(to), to, order: 0 }))
  if (!after.length) return before.map((from) => ({ from, to: furled(from), order: 0 }))
  const count = Math.max(before.length, after.length)
  const [a, b] = [[...before].sort(across), [...after].sort(across)]
  return Array.from({ length: count }, (_, i) => ({
    from: pick(a, i, count),
    to: pick(b, i, count),
    order: Math.abs((2 * i) / Math.max(1, count - 1) - 1),
  }))
}

/** The order of a ring that goes with its portrait: it leaves first and takes the straight way. */
export const ahead = -1
/** Where on its circle a ring begins. */
function begins({ points }: Cord) {
  const [x, y] = points[0] ?? [0, 0]
  const middle = (axis: 0 | 1) => points.reduce((sum, point) => sum + point[axis], 0) / points.length
  return Math.atan2(y - middle(1), x - middle(0))
}
/** Turns a ring until it begins on the same side as the other one, or it would crumple halfway. */
function turned(ring: Cord, like: Cord): Cord {
  const open = ring.points.slice(0, -1)
  const by = Math.round(((begins(like) - begins(ring)) / (Math.PI * 2)) * open.length)
  const first = ((by % open.length) + open.length) % open.length
  if (!first) return ring
  const points = [...open.slice(first), ...open.slice(0, first)]
  return { ...ring, points: [...points, ...points.slice(0, 1)] }
}

const mean = (cords: Cord[], axis: 0 | 1) => {
  const spots = cords.flatMap(({ points }) => points)
  return spots.reduce((sum, point) => sum + point[axis], 0) / spots.length
}
/** The end that is nearer to the portrait holds the thread. A twig always holds on to its bough. */
function holder(hearts: Cord[]) {
  const [x, y] = [mean(hearts, 0), mean(hearts, 1)]
  const far = ([a, b]: Spot = [0, 0]) => Math.hypot(a - x, b - y)
  return (cord: Cord) => {
    if (!hearts.length || cord.perch) return {}
    return far(cord.points.at(-1)) < far(cord.points[0]) ? { order: backwards } : {}
  }
}
export const underMenu = ({ key }: Cord) => /^(rail|open)/.test(key)
/** Between the tree and a page nothing crosses the words: only the ring travels, everything else is drawn in and out. */
export function pass(before: Cord[], after: Cord[], pinned: (ring: Cord) => Cord): Pair[] {
  const old = new Map(before.filter(underMenu).map((cord) => [cord.key, cord]))
  const stay = after.flatMap((to) => {
    const from = old.get(to.key)
    return from ? [{ from, to, order: 0 }] : []
  })
  const kept = new Set(stay.map(({ to }) => to.key))
  const [loose, fresh] = [before, after].map((cords) => cords.filter(({ key }) => !kept.has(key))) as [Cord[], Cord[]]
  const [here, there] = [loose, fresh].map((cords) => cords.filter((cord) => cord.heart)) as [Cord[], Cord[]]
  const both = here.length > 0 && there.length > 0
  const own = (cord: Cord) => both && cord.heart
  const [left, right] = [holder(here), holder(there)]
  const ring = both
    ? mate(here, there).map(({ from, to }) => ({ from: turned(pinned(from), to), to, order: ahead }))
    : []
  return [
    ...loose.filter((cord) => !own(cord)).map((from) => ({ from, to: drawnOut(from), ...left(from) })),
    ...fresh.filter((cord) => !own(cord)).map((to) => ({ from: drawnOut(to), to, ...right(to) })),
    ...ring,
    ...stay,
  ]
}
/** More of a page has come: its threads are at once where the words are, and the new ones are drawn in where they lie. */
export function join(before: Cord[], after: Cord[]): Pair[] {
  const old = new Set(before.map(({ key }) => key))
  return after.map((to) => ({ from: old.has(to.key) ? to : drawnOut(to), to }))
}
/** On one cloth the camera carries the eye, so a thread is drawn out where it lies and never crumples. */
export function match(before: Cord[], after: Cord[]): Pair[] {
  const old = new Map(before.map((cord) => [cord.key, cord]))
  const kept = new Set(after.flatMap(({ key }) => (old.has(key) ? [key] : [])))
  const stay = after.flatMap((to) => {
    const from = old.get(to.key)
    return from ? [{ from, to }] : []
  })
  const leaving = before.filter(({ key }) => !kept.has(key)).map((from) => ({ from, to: drawnOut(from) }))
  return [...leaving, ...after.filter(({ key }) => !kept.has(key)).map((to) => ({ from: drawnOut(to), to })), ...stay]
}
