import { along, backwards, drawnOut, furled, spot, world, type Cord, type Pair, type Spot } from './yarn.ts'

const nothing: Cord = { key: '', points: [[0, 0]], color: '#000', width: 0, space: world }
const pick = (cords: Cord[], i: number, count: number) => cords[Math.floor((i * cords.length) / count)] ?? nothing
const tip = ({ points }: Cord) => points.at(-1) ?? [0, 0]
const across = (a: Cord, b: Cord) => tip(a)[0] - tip(b)[0] || tip(a)[1] - tip(b)[1]
const stem = (key: string) => key.split('|')[0] ?? key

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

type End = 'from' | 'to'
interface Shoot {
  bough: string
  at: number
  forks: Map<string, Cord>
}
function shootsOf(cords: Cord[]) {
  const shoots = new Map<string, Shoot>()
  for (const cord of cords) {
    if (!cord.perch) continue
    const { bough, at, shoot, fork } = cord.perch
    const known = shoots.get(shoot) ?? { bough, at, forks: new Map<string, Cord>() }
    known.forks.set(fork, cord)
    shoots.set(shoot, known)
  }
  return [...shoots.values()]
}
/** Draws a fork that has no counterpart into the fork below it, or into the bough itself. */
function drawn(cord: Cord, fork: string, forks: Map<string, Cord>, base: Spot): Cord {
  for (let below = fork.slice(0, -1); below; below = below.slice(0, -1)) {
    const host = forks.get(below)
    const arm = host?.sway?.arms.at(-1)
    if (!host) continue
    const sway = arm && { arms: cord.points.map(() => arm), seeds: host.sway?.seeds ?? ([0, 0] as const) }
    return { ...furled(cord, tip(host), sway), width: 0 }
  }
  return { ...furled(cord, base, undefined), width: 0 }
}
/** A leaf becomes the nearest leaf of the other shoot, whatever the number of forks before it. */
function counterpart(fork: string, forks: Map<string, Cord>, used: Set<string>) {
  if (forks.has(fork) && !used.has(fork)) return fork
  if (!fork.endsWith('l')) return undefined
  return [...forks.keys()].find(
    (other) => other.endsWith('l') && !used.has(other) && other.startsWith(fork.slice(0, -1)),
  )
}
/** A whole shoot without a counterpart is drawn into its bough quickly, or grows out of it at the end. */
const wither = ({ forks }: Shoot, end: End, { from, to, order }: Ride): Pair[] =>
  [...forks.values()].map((cord) =>
    end === 'from'
      ? { from: cord, to: { ...furled(cord, to, undefined), bud: from }, order }
      : { from: { ...furled(cord, from, undefined), bud: to }, to: cord, order },
  )
/** One shoot turns into another, fork by fork. What is left over is drawn in, what is missing grows out. */
function regrow(old: Shoot, next: Shoot, { from: base, to: goal, order }: Ride): Pair[] {
  const used = new Set<string>()
  const kept = [...next.forks].map(([fork, to]): Pair => {
    const other = counterpart(fork, old.forks, used) ?? ''
    used.add(other)
    return { from: old.forks.get(other) ?? drawn(to, fork, old.forks, base), to, order }
  })
  const spare = [...old.forks].filter(([fork]) => !used.has(fork))
  return [...kept, ...spare.map(([fork, from]) => ({ from, to: drawn(from, fork, next.forks, goal), order }))]
}
interface Ride {
  from: Spot
  to: Spot
  order: number
}
/** The place on a moving bough where a shoot sits, at both ends of the flight. */
const rideOn = ({ from, to, order = 0 }: Pair, at: number): Ride => ({
  from: along(from.points, at, spot),
  to: along(to.points, at, spot),
  order,
})
function boughsBy(end: End, pairs: Pair[]) {
  const found = new Map<string, Pair[]>()
  for (const pair of pairs)
    for (const key of new Set([pair[end].key, stem(pair[end].key)])) found.set(key, [...(found.get(key) ?? []), pair])
  return found
}
/** Twigs travel on their boughs, so the tree stays one tree all the way. */
function graft(before: Cord[], after: Cord[], mains: Pair[]): Pair[] {
  const free = new Set(shootsOf(before))
  const [leaving, coming] = [boughsBy('from', mains), boughsBy('to', mains)]
  const perched = new Map<string, Shoot[]>()
  for (const shoot of free) perched.set(shoot.bough, [...(perched.get(shoot.bough) ?? []), shoot])
  const grown = shootsOf(after).flatMap((next) => {
    const rides = coming.get(stem(next.bough)) ?? []
    const old = rides
      .flatMap(({ from }) => perched.get(from.key) ?? [])
      .filter((shoot) => free.has(shoot))
      .sort((a, b) => Math.abs(a.at - next.at) - Math.abs(b.at - next.at))[0]
    if (old) free.delete(old)
    const ride = rides.find(({ from }) => from.key === old?.bough) ?? rides[0]
    const path = ride ? rideOn(ride, next.at) : alone(next)
    return old ? regrow(old, next, path) : wither(next, 'to', path)
  })
  const spare = [...free].flatMap((old) => {
    const ride = leaving.get(old.bough)?.[0]
    return wither(old, 'from', ride ? rideOn(ride, old.at) : alone(old))
  })
  return [...spare, ...grown]
}
function alone({ forks }: Shoot): Ride {
  const at = [...forks.values()][0]?.points[0] ?? [0, 0]
  return { from: at, to: at, order: 0 }
}
const mean = (cords: Cord[], axis: 0 | 1) => {
  const spots = cords.flatMap(({ points }) => points)
  return spots.reduce((sum, point) => sum + point[axis], 0) / spots.length
}
/** The end that is nearer to the portrait holds the thread. A twig always holds on to its bough. */
function holds(cord: Cord, hearts: Cord[]) {
  if (!hearts.length || cord.perch) return {}
  const [x, y] = [mean(hearts, 0), mean(hearts, 1)]
  const far = ([a, b]: Spot = [0, 0]) => Math.hypot(a - x, b - y)
  return far(cord.points.at(-1)) < far(cord.points[0]) ? { order: backwards } : {}
}
const underMenu = ({ key }: Cord) => /^(rail|open)/.test(key)
/** Between the tree and a page nothing crosses the words: only the ring travels, everything else is drawn in and out. */
export function pass(before: Cord[], after: Cord[], pinned: (ring: Cord) => Cord): Pair[] {
  const old = new Map(before.filter(underMenu).map((cord) => [cord.key, cord]))
  const stay = after.flatMap((to) => {
    const from = old.get(to.key)
    return from ? [{ from, to }] : []
  })
  const kept = new Set(stay.map(({ to }) => to.key))
  const [loose, fresh] = [before, after].map((cords) => cords.filter(({ key }) => !kept.has(key))) as [Cord[], Cord[]]
  const [here, there] = [loose, fresh].map((cords) => cords.filter((cord) => cord.heart)) as [Cord[], Cord[]]
  const both = here.length > 0 && there.length > 0
  const own = (cord: Cord) => both && cord.heart
  const ring = both
    ? mate(here, there).map(({ from, to }) => ({ from: turned(pinned(from), to), to, order: ahead }))
    : []
  return [
    ...loose.filter((cord) => !own(cord)).map((from) => ({ from, to: drawnOut(from), ...holds(from, here) })),
    ...fresh.filter((cord) => !own(cord)).map((to) => ({ from: drawnOut(to), to, ...holds(to, there) })),
    ...ring,
    ...stay,
  ]
}
/** Finds for every cord where it comes from and where it goes, so none appears or vanishes on its own. */
export function match(before: Cord[], after: Cord[], flowing: boolean): Pair[] {
  const old = new Map(before.map((cord) => [cord.key, cord]))
  const kept = new Set(after.flatMap(({ key }) => (old.has(key) ? [key] : [])))
  const stay = after.flatMap((to) => {
    const from = old.get(to.key)
    return from ? [{ from, to }] : []
  })
  const loose = before.filter(({ key }) => !kept.has(key))
  const fresh = after.filter(({ key }) => !kept.has(key))
  if (!flowing || !loose.length || !fresh.length) {
    // On one cloth the camera carries the eye, so a thread is drawn out where it lies and never crumples.
    const leaving = loose.map((from) => ({ from, to: drawnOut(from) }))
    return [...leaving, ...fresh.map((to) => ({ from: drawnOut(to), to })), ...stay]
  }
  // Roots stay roots where both trees have them, and the lines under the menu draw themselves.
  const rooted = loose.some(({ root }) => root) && fresh.some(({ root }) => root)
  const crowned = loose.some(({ heart }) => heart) && fresh.some(({ heart }) => heart)
  const part = ({ key, root, heart }: Cord) => {
    if (crowned && heart) return 'heart'
    return /^(rail|open)\|/.test(key) ? 'line' : rooted && root ? 'root' : 'bough'
  }
  const mains = (['root', 'bough', 'line'] as const).flatMap((group) => {
    const own = (cord: Cord) => !cord.perch && part(cord) === group
    return mate(loose.filter(own), fresh.filter(own))
  })
  const own = (cord: Cord) => part(cord) === 'heart'
  const ring = crowned
    ? mate(loose.filter(own), fresh.filter(own)).map(({ from, to }) => ({ from: turned(from, to), to, order: ahead }))
    : []
  return [...ring, ...graft(loose, fresh, mains), ...mains, ...stay]
}
