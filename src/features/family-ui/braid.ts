import { center, strandsFrom, type Strand } from './chain.ts'
import { bezier, chance } from './strand.ts'
import { backwards, drawnOut, fixed, furled, isFurled, page, world, type Braid, type Cord, type Pair, type Spot } from './yarn.ts'

/** Where a cord is on the screen. */
export type Seen = (cord: Cord) => Spot[]
interface Room {
  /** How the threads that leave are seen now, and how the new ones will be seen in the end. */
  before: Seen
  after: Seen
  /** The smaller side of the screen decides how far the threads fan out. */
  size: number
  /** Set when a portrait flies ahead: the threads follow it in one taut strand, and its ring is not one of them. */
  trailing?: { w: number; h: number }
}
const links = 24

/** The free part of a thread between its two places: one calm bend, close beside its neighbours. */
function bend([from, to]: [Spot, Spot], { size }: Room, random: () => number): Spot[] {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
  const far = Math.hypot(dx, dy) || 1
  const lift = far * 0.12
  const line = bezier([from, [from[0] + dx * 0.15, from[1] - lift], [to[0] - dx * 0.35, to[1] - lift * 0.6], to], links - 1)
  const aside = (random() - 0.5) * 2 * size * 0.012
  return line.map(([x, y], i): Spot => {
    const off = aside * Math.sin((Math.PI * i) / (links - 1)) ** 2
    return [x - (dy / far) * off, y + (dx / far) * off]
  })
}
/** Behind a portrait the thread leaves the one tree and enters the other without a corner. */
function trailed(out: Spot[], into: Spot[]): Spot[] {
  const [from, to] = [out.at(-1) ?? [0, 0], into[0] ?? [0, 0]] as [Spot, Spot]
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.35
  const on = (end: Spot, next: Spot = end): Spot => {
    const [dx, dy] = [end[0] - next[0], end[1] - next[1]]
    const long = Math.hypot(dx, dy) || 1
    return [end[0] + (dx / long) * far, end[1] + (dy / long) * far]
  }
  return bezier([from, on(from, out.at(-4)), on(to, into[3]), to], links - 1)
}
/** A thread that is pulled rounds its corners, the wider the more points it takes together. Its two ends stay where they are. */
function rounded(points: Spot[], wide: number) {
  const mean = (line: Spot[]) => {
    const sums: Spot[] = [[0, 0]]
    for (const [x, y] of line) {
      const [a, b] = sums.at(-1) ?? [0, 0]
      sums.push([a + x, b + y])
    }
    return line.map((spot, i): Spot => {
      const side = Math.min(wide, i, line.length - 1 - i)
      const [from, to] = [sums[i - side] ?? spot, sums[i + side + 1] ?? spot]
      return [(to[0] - from[0]) / (2 * side + 1), (to[1] - from[1]) / (2 * side + 1)]
    })
  }
  return mean(mean(points))
}
/** How far along the thread every point is, from 0 to 1. A page is long, and what lies below the screen takes little time. */
function lengths(points: Spot[], screen?: Room['trailing']) {
  let sum = 0
  const hidden = (y: number) => !!screen && (y < 0 || y > screen.h)
  const at = points.map(([x, y], i) => {
    const [a, b] = points[i - 1] ?? [x, y]
    return (sum += Math.sqrt((x - a) ** 2 + (y - b) ** 2) * (hidden(y) && hidden(b) ? 0.04 : 1))
  })
  return at.map((n) => n / (sum || 1))
}
/** The whole way of one thread: out of its old place, across to the other tree and into the new one. */
function way(old: Strand, next: Strand, room: Room, name: string): Braid {
  const out = [...[...old.points].reverse(), ...[...old.lead].reverse()]
  const into = [...next.lead, ...next.points]
  const ends: [Spot, Spot] = [out.at(-1) ?? [0, 0], into[0] ?? [0, 0]]
  const across = room.trailing ? trailed(out, into) : bend(ends, room, chance(name))
  const free = [...out, ...across.slice(1, -1)]
  const loose = [...free, ...into]
  const tight = [...rounded(free, room.trailing ? 1 : 8), ...into]
  const arc = lengths(loose.map(([x, y], i) => [(x + (tight[i]?.[0] ?? x)) / 2, (y + (tight[i]?.[1] ?? y)) / 2]), room.trailing)
  const here = loose.length - next.points.length
  return {
    loose,
    tight,
    arc,
    /** Where the thread ends before it sets off, and where it begins when it has arrived. */
    gone: arc[old.points.length - 1] ?? 0,
    here: arc[here] ?? 1,
    settled: loose.length - into.length,
    shadeA: old.shade && [...old.shade].reverse(),
    shadeB: next.shade,
  }
}
const mains = (cords: Cord[]) => cords.filter((cord) => !cord.perch && !line(cord) && !isFurled(cord))
/** The lines under the menu draw themselves. */
const line = ({ key }: Cord) => /^(rail|open)\|/.test(key)
/** The outer boughs of the first tree come undone first, and what is closest to the person is tied first. */
function turnOf({ cord: { key }, depth }: Strand) {
  const [, arm, strand] = /^(?:crown|ground)(\d)\|(\d)/.exec(key) ?? []
  return arm ? 4 - Math.abs(Number(arm) - 3.5) + Number(strand) / 10 + (key.startsWith('g') ? 0.25 : 0) : depth
}
const inTurn = (strands: Strand[]) => [...strands].sort((a, b) => turnOf(a) - turnOf(b))
/** More threads than this would only cost time. The others are drawn in and out where they lie. */
const most = 230
const reach = { deepest: 3, most: 60 }
/** The frame of a page hangs on one thread: the portrait, a trunk, a garland, the other trunk and its roots. */
const framed = { deepest: 6, most: 60 }

/** One tree is untied and the other one is tied from the same threads. Nothing is cut and nothing crumples. */
export function tie(before: Cord[], after: Cord[], room: Room): Pair[] {
  const [loose, fresh] = [mains(before), mains(after)]
  const neck = (cords: Cord[], seen: Seen): Spot => {
    const crown = cords.filter(({ key }) => key.startsWith('crown'))
    if (crown.length) return center(crown.map((cord) => seen(cord)[0] ?? [0, 0]))
    const heart = cords.find((cord) => cord.heart)
    const main = heart ?? cords[0]
    return main ? center(seen(main)) : [0, 0]
  }
  const here = neck(loose, room.before)
  const there = neck(fresh, room.after)
  const strands = (hub: Spot, cords: Cord[], seen: Seen) => {
    const far = cords.some(({ space }) => space === page) ? framed : reach
    const all = strandsFrom(hub, cords, seen, { ...far, bare: !!room.trailing })
    return inTurn(room.trailing ? all.filter(({ cord }) => !cord.heart) : all).slice(0, most)
  }
  const old = strands(there, loose, room.before)
  const next = strands(here, fresh, room.after)
  const count = old.length && next.length ? Math.max(old.length, next.length) : 0
  const tied = Array.from({ length: count }, (_, i) => i).flatMap((i): Pair[] => {
    const [from, to] = [old[Math.floor((i * old.length) / count)], next[Math.floor((i * next.length) / count)]]
    if (!from || !to) return []
    const name = `${from.cord.key}${to.cord.key}${String(i)}`
    return [{ from: from.cord, to: to.cord, order: i / Math.max(1, count - 1), braid: way(from, to, room, name) }]
  })
  return [...rest(before, after, tied, { here, there, room }), ...tied]
}
interface Sides {
  here: Spot
  there: Spot
  room: Room
}
/** A twig is small, so it never travels. It draws back into its bough as a whole, or comes out of it. */
function tucked(cords: Cord[]) {
  const bases = new Map(cords.flatMap(({ perch, points }) => (perch?.fork === 't' ? [[perch.shoot, points[0]] as const] : [])))
  return (cord: Cord) => ({ ...furled(cord, bases.get(cord.perch?.shoot ?? '')), width: 0 })
}
/** Twigs hide before their bough sets off and come out when it has arrived. Distant boughs are drawn in and out. */
function rest(before: Cord[], after: Cord[], tied: Pair[], { here, there, room }: Sides): Pair[] {
  const turns = (end: 'from' | 'to') => new Map(tied.map((pair) => [pair[end].key, pair.order ?? 0]))
  const [leaving, coming] = [turns('from'), turns('to')]
  const turn = (cord: Cord, known: Map<string, number>, [seen, hub]: [Seen, Spot]) => {
    const order = known.get(cord.perch?.bough ?? '') ?? (cord.perch ? 0 : 1)
    if (cord.perch) return order
    const points = seen(cord)
    const far = ([x, y]: Spot = [0, 0]) => Math.hypot(x - hub[0], y - hub[1])
    return far(points.at(-1)) < far(points[0]) ? backwards + order : order
  }
  const [into, outOf] = [tucked(before), tucked(after)]
  return [
    ...before
      .filter(({ key }) => !leaving.has(key))
      .map((from) => ({ from, to: from.perch ? into(from) : drawnOut(from), order: turn(from, leaving, [room.before, here]) })),
    ...after
      .filter(({ key }) => !coming.has(key))
      .map((to) => ({ from: to.perch ? outOf(to) : drawnOut(to), to, order: turn(to, coming, [room.after, there]) })),
  ]
}
/** What is seen of a thread on its way: where it begins and ends, and its points between. */
export function slid({ from, to, braid }: Pair, [tail, head]: readonly [number, number], m: number, widths: readonly [number, number]): Cord {
  const points = (braid?.loose ?? []).flatMap(([x, y], i): Spot[] => {
    const at = braid?.arc[i] ?? 0
    const [a, b] = braid?.tight[i] ?? [x, y]
    return at >= tail && at <= head ? [[x + (a - x) * m, y + (b - y) * m]] : []
  })
  const kept: Cord = { ...to, color: m < 0.5 ? from.color : to.color, points, width: widths[0] + (widths[1] - widths[0]) * m, space: fixed }
  delete kept.shade
  delete kept.tapers
  delete kept.heart
  return points.length > 1 ? kept : { ...kept, points: [[0, 0], [0, 0]], space: world }
}
