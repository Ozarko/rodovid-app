import type { Motion } from './perching.ts'
import { beak, clamp, drawn, mix, rest, smooth, type Seat, type Stance } from './stance.ts'
import { rising } from './takeoff.ts'
import { back, front, type Place } from './wattle.ts'

export type Spot = readonly [x: number, y: number]
export interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
/** What the swallow finds on the screen: the nest it leaves, and its own place on the edge of it. */
export interface Start {
  home: Place
  edge: { x: number; y: number; size: number }
}
/** Where the nest is going: its place in the menu, the lower edge of the menu and the words under it. */
export interface Goal {
  place: Place
  floor: number
  title?: Box | undefined
}
const origin: Spot = [0, 0]
const plus = ([a, b]: Spot, [c, d]: Spot, by = 1): Spot => [a + c * by, b + d * by]
const long = ([x, y]: Spot) => Math.hypot(x, y)
const unit = (way: Spot): Spot => plus(origin, way, 1 / (long(way) || 1))

/** From one place to another, leaving and arriving with the given speed. */
function bend([a, da]: readonly [Spot, Spot], [b, db]: readonly [Spot, Spot], t: number): Spot {
  const [u, v] = [t * t * (3 - 2 * t), t * (1 - t)]
  return plus(plus(plus(a, plus(b, a, -1), u), da, v * (1 - t)), db, -v * t)
}
/** A line through the places without a corner. It begins and ends in the given directions. */
function through(places: readonly Spot[], first: Spot, last: Spot): Spot[] {
  const ways = places.map((here, i) => {
    const [before, next] = [places[i - 1], places[i + 1]]
    if (!before || !next) return unit(before ? last : first)
    const [a, b] = [plus(here, before, -1), plus(next, here, -1)]
    return unit(plus(plus(origin, a, long(b) / long(a)), b, long(a) / long(b)))
  })
  return places.flatMap((b, i) => {
    const [a, from, to] = [places[i - 1], ways[i - 1], ways[i]]
    if (!a || !from || !to) return [b]
    const far = long(plus(b, a, -1))
    const steps = Math.max(8, Math.ceil(far / 2))
    const [leave, reach] = [plus(origin, from, far), plus(origin, to, far)]
    return Array.from({ length: steps }, (_, j) => bend([a, leave], [b, reach], (j + 1) / steps))
  })
}
/** The place at every distance along a line, and how far along it each of its points lies. */
function measured(line: readonly Spot[]) {
  let sum = 0
  const far = line.map((spot, i) => (sum += long(plus(spot, line[i - 1] ?? spot, -1))))
  const at = (s: number): Spot => {
    let [low, high] = [0, line.length - 1]
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if ((far[middle] ?? 0) > s) high = middle
      else low = middle
    }
    const [a, b] = [line[low] ?? origin, line[high] ?? origin]
    const [near, next] = [far[low] ?? 0, far[high] ?? 0]
    return plus(a, plus(b, a, -1), (s - near) / (next - near || 1))
  }
  return { at, far, length: sum }
}
/** How far it has come after `t` of `time`, when it begins and ends with the given speed. */
const paced = (length: number, time: number, [from, to]: Spot) => (t: number) =>
  bend([[0, 0], [from * time, 0]], [[length, 0], [to * time, 0]], clamp(t / time))[0]

const speed = (at: (ms: number) => Spot, ms: number) => plus(origin, plus(at(ms + 6), at(ms - 6), -1), 1 / 12)
/** Which way it faces. It turns only when it clearly flies the other way, and it takes its time. */
function facing(at: (ms: number) => Spot, [from, to]: Spot, first: number, last?: number) {
  let side = first
  const sides = Array.from({ length: Math.ceil((to - from) / 10) }, (_, i) => {
    const [dx, dy] = speed(at, from + i * 10)
    if (Math.abs(dx) > 0.62 * Math.hypot(dx, dy)) side = dx < 0 ? 1 : -1
    return side
  })
  const end = last ?? side
  return (ms: number) => {
    let sum = 0
    for (let i = -10; i <= 10; i++) {
      const k = Math.floor((ms - from) / 10) + i
      const t = (ms - from) / 10 - Math.floor((ms - from) / 10)
      const weight = i === -10 ? 1 - t : i === 10 ? t : 1
      sum += weight * (k < 0 ? first : k > sides.length - 14 ? end : (sides[k] ?? end))
    }
    return sum / 20
  }
}
/** The body follows the way: it leans into a climb, beats harder there and glides while it sinks. */
function carriage([dx, dy]: Spot, beat: number) {
  const climb = clamp((Math.atan2(-dy, Math.abs(dx) + 0.03) * 90) / Math.PI, -24, 26)
  const power = clamp(0.62 + climb / 40, 0.28, 1)
  return { tilt: climb, nod: -0.5 * climb, lift: 0.3 + 0.5 * power * Math.cos((beat / 1000) * 10 * Math.PI) }
}
const calm: Stance = { ...rest({ side: 1, angle: 0 }), x: 0, y: 0 }
/** It leaps out of the nest. `beat` moves only the wings, so that it can wait in the air. */
export function climbing({ home, edge }: Start, ms: number, beat = ms): Stance {
  const { x, y, tilt } = rising(ms / 1000)
  const size = (home.scale * (edge.size + 0.42 * clamp(ms / 1000))) / drawn
  const place = { x: home.x + (x + edge.x) * home.scale, y: home.y + (y + edge.y + 5) * home.scale }
  return { ...calm, ...place, size, tilt, lift: rising(beat / 1000).lift }
}
/** The sign is circled from its right side over the top and round beneath it. */
function ring({ x, y, scale }: Place) {
  const first = 0.05
  const at = (a: number): Spot => [x + 4 * scale + 62 * scale * Math.cos(a), y + (11 - 38 * Math.sin(a)) * scale]
  const line = Array.from({ length: 96 }, (_, i) => at(first + (i * Math.PI) / 48))
  const near = (a: number) => Math.round(((a - first) * 48) / Math.PI)
  return { line, over: near(1.9), below: near(1.5 * Math.PI + 0.1), first: unit(plus(at(first + 0.01), at(first), -1)) }
}
/** From the air over the crown to the menu: early up, between the menu and the words, and once around the sign. */
export function voyage(start: Start, { place, floor, title }: Goal, since: number) {
  const climb = (ms: number): Spot => {
    const { x, y } = climbing(start, ms)
    return [x, y]
  }
  const [from, lane, circle] = [climb(since), floor + 9, ring(place)]
  const gate: Spot = [place.x + 112 * place.scale, lane - 3]
  const words = title?.right ?? gate[0]
  // Over the words themselves it would hide them, so it passes them on the right.
  const beside: Spot[] = !title || from[0] > words + 130 ? [[words + 110, lane + 4], [(words + gate[0]) / 2, lane]] : [[words + 32, title.bottom - 10], [words - 8, lane + 2]]
  const entry = circle.line[0] ?? from
  const way = through([from, ...beside, gate, entry], speed(climb, since), circle.first)
  const road = measured([...way, ...circle.line.slice(1)])
  const length = road.far[way.length - 1] ?? 0
  const mark = (i: number) => road.far[way.length - 1 + i] ?? 0
  const time = clamp(520 + length * 0.56, 780, 980)
  const pace = (mark(circle.below) - length) / 640
  const along = paced(length, time, [long(speed(climb, since)), pace])
  const reached = since + time
  const moment = (i: number) => reached + (mark(i) - length) / pace
  const body = (ms: number): Spot => {
    if (ms <= since) return climb(ms)
    return road.at(ms < reached ? along(ms - since) : length + pace * (ms - reached))
  }
  const [loosen, leave] = [moment(circle.over), moment(circle.below)]
  const turn = facing(body, [since, leave + 200], 1)
  const stance = (ms: number, beat = ms): Stance => {
    const before = climbing(start, Math.min(ms, since + 240), beat)
    if (ms <= since) return before
    const [x, y] = body(ms)
    const size = before.size + ((0.8 * place.scale) / drawn - before.size) * smooth((ms - since) / time)
    const now = { ...calm, ...carriage(speed(body, ms), beat) }
    return { ...mix(before, now, smooth((ms - since) / 240)), x, y, size, turn: turn(ms) }
  }
  return { body, stance, since, reached, loosen, leave, lane }
}
export type Voyage = ReturnType<typeof voyage>

/** The thread is in the beak from the leap on. Every strand passes a place in `whole`, `apart` after the one before. */
const [leap, whole, apart, gather, spill, calmly] = [160, 280, 16, 260, 120, 90] as const
/** The way is known for this long before the goal has to be. */
export const ahead = leap + gather + 20
const strands = [...back, ...front]
/** What has to be known to lay the threads at one moment. */
export interface Reeling {
  start: Start
  goal?: Goal | undefined
  voyage?: Voyage | undefined
}
/** It starts from rest, catches up with the swallow and comes to rest again where it belongs. */
function clock(ms: number, late: number, end: number) {
  const t = Math.max(0, ms - leap - late)
  const x = clamp(t / 250)
  const now = leap + t - 250 * x * (1 - x) ** 2
  if (now < end - calmly) return now
  return end - Math.max(0, end + calmly - now) ** 2 / (4 * calmly)
}
/** A place on a strand of the nest. 0 is its left end and 1 its right one. */
function laid(line: readonly Spot[], t: number, { x, y, scale }: Place): Spot {
  const far = clamp(t) * (line.length - 1)
  const i = Math.min(line.length - 2, Math.floor(far))
  const [a, b] = [line[i] ?? origin, line[i + 1] ?? origin]
  return plus([x, y], plus(a, plus(b, a, -1), far - i), scale)
}
/** The way of one strand: off the nest, after the swallow, and onto the sign. */
function track(index: number, { start, goal, voyage }: Reeling) {
  const line = strands[index]?.line ?? []
  const body = (ms: number): Spot => {
    if (voyage) return voyage.body(ms)
    const { x, y } = climbing(start, ms)
    return [x, y]
  }
  const width = start.home.scale * (1.6 + 0.5 * (index % 5))
  const free = (ms: number): Spot => {
    const [dx, dy] = unit(plus(body(ms + 14), body(ms - 14), -1))
    return plus(body(ms), [-dy, dx], width * Math.sin((ms / 250) * 2 * Math.PI + index * 2.4))
  }
  const ends = (t: number, place: Place): readonly [Spot, Spot] => {
    const [a, b] = [laid(line, t ? 1 - 1 / 29 : 0, place), laid(line, t ? 1 : 1 / 29, place)]
    return [t ? b : a, plus(origin, plus(b, a, -1), 29 / whole)]
  }
  const tie = (a: readonly [Spot, Spot], b: readonly [Spot, Spot], time: number) => (ms: number) =>
    bend([a[0], plus(origin, a[1], time)], [b[0], plus(origin, b[1], time)], ms / time)
  const off = tie(ends(1, start.home), [free(leap + gather), speed(free, leap + gather)], gather)
  const loosen = voyage?.loosen ?? Infinity
  const on = voyage && goal && tie([free(loosen), speed(free, loosen)], ends(0, goal.place), spill)
  return (ms: number): Spot => {
    if (ms <= leap) return laid(line, 1 - (leap - ms) / whole, start.home)
    if (ms < leap + gather) return off(ms - leap)
    if (!on || ms <= loosen) return free(ms)
    return ms < loosen + spill ? on(ms - loosen) : laid(line, (ms - loosen - spill) / whole, goal.place)
  }
}
/** Lays the threads for a journey. The answer tells where every strand is, and how large it is drawn. */
export function reel(journey: Reeling) {
  const { start, goal, voyage } = journey
  const tracks = strands.map((_, i) => track(i, journey))
  const end = voyage ? voyage.loosen + spill + whole : Infinity
  const loosen = voyage?.loosen ?? Infinity
  const draw = (ms: number, bird: Stance): Spot[][] => {
    const tip = plus(beak(bird), [bird.x, bird.y], -1)
    const held = 1 - smooth((ms - loosen) / 130)
    return tracks.map((at, i) => {
      const head = clock(ms, i * apart, end)
      return Array.from({ length: 30 }, (_, j): Spot => {
        const when = head - whole * (1 - j / 29)
        // Near the beak the thread leads to the beak, and farther back it follows the middle of the way.
        const pull = held && held * smooth((when - leap) / gather) * (1 - smooth((ms - when) / 150))
        return plus(at(when), tip, pull)
      })
    })
  }
  const scale = (ms: number) =>
    goal && voyage ? start.home.scale + (goal.place.scale - start.home.scale) * smooth((ms - voyage.since) / (voyage.reached - voyage.since)) : start.home.scale
  return { draw, scale, done: end + calmly + apart * (strands.length - 1) }
}
export const widths = strands.map(({ width }) => width)

/** How it goes on from the sign: its pose, its speed for a millisecond, and the places it passes on its way. */
export interface Onward {
  from: Stance
  speed: Spot
  by: readonly Spot[]
}
/** From the menu down to its person, at the speed it already has. It lands from outside, like every time. */
export function homeward({ from, speed: pace, by }: Onward, seat: Seat): Motion {
  const end = rest(seat)
  const { side } = seat
  const out: Spot = [end.x + side * 92, end.y - 66]
  const road = measured(through([[from.x, from.y], ...by, out, [end.x, end.y]], pace, [-side, 0.5]))
  const time = clamp(700 + road.length * 1.3, 1300, 2100)
  const along = paced(road.length, time, [long(pace), 0])
  const body = (ms: number) => road.at(along(ms))
  const turn = facing(body, [0, time], from.turn < 0 ? -1 : 1, side)
  const at = (ms: number): Stance => {
    if (ms >= time) return end
    const open = smooth((time - ms) / 190)
    const brake = Math.sin(Math.PI * clamp((ms - time + 420) / 420))
    const { tilt, nod, lift } = carriage(speed(body, clamp(ms, 6, time - 6)), ms)
    const [x, y] = body(ms)
    const size = from.size + (end.size - from.size) * smooth(ms / time)
    const lean = open * tilt * (1 - brake) + 15 * brake * smooth((time - ms) / 120)
    return { ...end, x, y, size, turn: turn(ms), tilt: lean, nod: open * nod * (1 - brake), lift: open * lift, flick: 9 * brake }
  }
  return { time, seat, flying: true, at }
}
