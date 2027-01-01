import { reading, type Motion } from './perching.ts'
import { radius } from './layout.ts'
import { clamp, home, rest, resting, smooth, type Seat, type Side, type Stance } from './stance.ts'

type Spot = readonly [number, number]
const bump = (t: number) => Math.sin(Math.PI * clamp(t))

/** A round line through the given places. */
function curve(places: readonly Spot[]): Spot[] {
  const line: Spot[] = []
  const place = (i: number) => places[clamp(i, 0, places.length - 1)] ?? [0, 0]
  for (let i = 0; i < places.length - 1; i++) {
    const [a, b, c, d] = [place(i - 1), place(i), place(i + 1), place(i + 2)]
    const at = (axis: 0 | 1, t: number) => {
      const [p, q, r, s] = [a[axis], b[axis], c[axis], d[axis]]
      return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)))
    }
    for (let step = 0; step < 16; step++) line.push([at(0, step / 16), at(1, step / 16)])
  }
  line.push(place(places.length - 1))
  return line
}
/** Walks along a line at an even speed. `u` runs from 0 to 1. */
function measured(line: Spot[]) {
  const far = [0]
  line.forEach(([x, y], i) => {
    const before = line[i - 1]
    if (before) far.push((far[i - 1] ?? 0) + Math.hypot(x - before[0], y - before[1]))
  })
  const length = far.at(-1) ?? 0
  const at = (u: number): Spot => {
    const want = clamp(u) * length
    const i = Math.max(
      1,
      far.findIndex((d) => d >= want),
    )
    const [a, b] = [line[i - 1] ?? [0, 0], line[i] ?? line[i - 1] ?? [0, 0]]
    const [near, next] = [far[i - 1] ?? 0, far[i] ?? 0]
    const t = next > near ? (want - near) / (next - near) : 0
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
  return { at, length }
}
/** Which way it faces along the line. It turns only when it clearly flies the other way. */
function facing(at: (u: number) => Spot, first: number, last: Side) {
  const count = 90
  let side = first
  const ways = Array.from({ length: count }, (_, i) => {
    const [a, b] = [at(i / count), at((i + 1) / count)]
    const dx = b[0] - a[0]
    if (Math.abs(dx) > 0.4 * Math.hypot(dx, b[1] - a[1])) side = dx < 0 ? 1 : -1
    return side
  })
  return (t: number, u: number) => (t <= 0 ? first : t > 0.92 ? last : (ways[Math.floor(clamp(u) * count)] ?? last))
}
/** It crouches, beats its wings while climbing, glides while sinking, and brakes before it lands. */
function wing(from: Stance, calm: Stance, line: Spot[], time: number) {
  const { at, length } = measured(line)
  const step = 9 / Math.max(9, length)
  const airborne = from.lift > 0.05
  const crouch = airborne ? 0 : Math.min(220, time * 0.1)
  const landing = Math.min(520, time * 0.2)
  const ease = (t: number) => (airborne ? 0.6 * t * (1 - t) ** 2 : 0) + smooth(t)
  const way = (ms: number) => ease(clamp((ms - crouch) / (time - crouch)))
  const side = facing(at, from.turn < 0 ? -1 : 1, calm.turn < 0 ? -1 : 1)
  const half = Math.min(100, time * 0.07)
  const turn = (ms: number) => {
    let sum = 0
    for (let i = -8; i <= 8; i++) sum += side((ms - crouch - half + (i * half) / 8) / time, way(ms + (i * half) / 8))
    return sum / 17
  }
  return (ms: number): Stance => {
    if (ms >= time) return calm
    const u = way(ms)
    const [x, y] = at(u)
    const [[px, py], [nx, ny]] = [at(u - step), at(u + step)]
    const open = (airborne ? 1 : smooth((ms - crouch * 0.6) / 110)) * smooth((time - ms) / 190)
    const climb = clamp((Math.atan2(py - ny, Math.abs(nx - px) + 4) * 90) / Math.PI, -24, 26)
    const power = clamp(0.62 + climb / 40, 0.28, 1)
    const brake = bump((ms - time + landing) / landing)
    const beat = Math.cos((ms / 1000) * 2 * Math.PI * 5)
    return {
      ...calm,
      x,
      y: y + (airborne ? 0 : 1.6 * bump(ms / 200)),
      size: from.size + (calm.size - from.size) * u,
      turn: turn(ms),
      tilt: open * climb * (1 - brake) + 15 * brake * smooth((time - ms) / 120) - (airborne ? 0 : 9 * bump(ms / 220)),
      lift: open * (0.3 + 0.5 * power * beat),
      nod: -0.5 * climb * open * (1 - brake),
      flick: 9 * brake,
    }
  }
}
const fly = (from: Stance, seat: Seat, line: Spot[], time: number): Motion => ({
  time,
  seat,
  flying: true,
  at: wing(from, rest(seat), line, time),
})
/* Ways from the right side, drawn around a portrait of 66. From the left one they are mirrored. All of them stay below the words. */
const ways = {
  /** Over the picture to the other side, where it turns in the air and lands facing the person. */
  cross: { time: 1750, over: true, by: [[24, -36], [-24, -27], [-70, -26], [-97, -36], [-86, -51]] },
  /** Away from the picture and round beneath it. */
  under: { time: 2650, over: true, by: [[82, -44], [112, -6], [104, 48], [60, 86], [0, 98], [-60, 86], [-104, 48], [-112, -4], [-86, -46]] },
  /** Once around the person and back to its place. */
  loop: { time: 3300, over: false, by: [[24, -34], [-32, -24], [-86, -16], [-112, 16], [-98, 60], [-50, 90], [4, 96], [60, 84], [102, 46], [112, 0], [86, -44]] },
} satisfies Record<string, { time: number; over: boolean; by: Spot[] }>

const around = radius / 66
export function swoop(name: keyof typeof ways, from: Seat): Motion {
  const { time, over, by } = ways[name]
  const start = rest(from)
  const seat: Seat = { ...from, side: over ? (from.side === 1 ? -1 : 1) : from.side, angle: home.angle }
  const end = rest(seat)
  const line = curve([[start.x, start.y], ...by.map(([x, y]): Spot => [x * from.side * around, y * around]), [end.x, end.y]])
  return fly(start, seat, line, time)
}
/** It follows its person to another page: low over the portrait, and it turns in the air to face them. */
export function joining(from: Stance, seat: Seat, time = 720): Motion {
  const beyond = from.x * seat.side < 0 && Math.abs(from.y) < Math.abs(from.x)
  if (!beyond) return passage(from, seat, time)
  const end = rest(seat)
  // Out of the height it comes down beside the name, not through it.
  const aside: Spot[] = from.y < -radius ? [[115, -30]] : []
  const last = [...aside, ...ways.cross.by.slice(2)].map(([x, y]): Spot => [-x * seat.side * around, y * around])
  return fly(from, seat, curve([[from.x, from.y], ...last, [end.x, end.y]]), time)
}
/** From wherever it is to a seat. It always comes in from the side, not over the name. */
export function passage(from: Stance, seat: Seat, time?: number): Motion {
  const end = rest(seat)
  const [dx, dy] = [end.x - from.x, end.y - from.y]
  const far = Math.hypot(dx, dy)
  const steep = far ? Math.abs(dy) / far : 0
  const wide = Math.min(1, far / 200)
  const [a, b]: Spot[] = [
    [from.x + dx * 0.3 + seat.side * 50 * steep * wide, from.y + dy * 0.2 - Math.min(130, far * 0.28)],
    [end.x + seat.side * (36 + 120 * steep) * wide, end.y - 14 * wide],
  ]
  const at = (axis: 0 | 1, t: number, [p, s]: Spot) => {
    const u = 1 - t
    return u ** 3 * p + 3 * u * u * t * (a?.[axis] ?? 0) + 3 * u * t * t * (b?.[axis] ?? 0) + t ** 3 * s
  }
  // Swallows fly in waves: a few strokes carry them up, then they glide down on open wings.
  const [waves, height] = [Math.max(1, Math.round(far / 240)), Math.min(15, far * 0.045)]
  const line = Array.from({ length: 129 }, (_, i): Spot => {
    const t = i / 128
    const wave = height * Math.sin(2 * Math.PI * waves * t) * bump(t)
    return [at(0, t, [from.x, end.x]), at(1, t, [from.y, end.y]) - wave]
  })
  return fly(from, seat, line, time ?? 640 + far * 2.6)
}
/** With the young: it bends down to them, looks around and bends down once more. */
const care = {
  nod: [[0, 0], [380, -34], [560, -10], [900, -38], [1100, -6], [1500, 12], [2200, 12], [2480, -36], [2700, -6], [3300, 0]],
  tilt: [[0, 0], [380, -12], [1100, -9], [1500, 0], [2200, 0], [2480, -13], [2800, 0]],
  flick: [[0, 0], [380, 6], [1100, 4], [1500, 0], [2200, 0], [2480, 7], [2900, 0]],
} as const
const stay = 3300
export type Perch = Pick<Stance, 'x' | 'y' | 'size'>
/** Over to the nest in the menu, a moment with the young, and back to its place. */
export function visit(seat: Seat, { x, y, size }: Perch): Motion {
  const start = rest(seat)
  const there: Stance = { ...rest(home), x, y, size }
  const far = Math.hypot(x - start.x, y - start.y)
  const time = clamp(900 + far * 2, 1500, 3400)
  const wide = (size / resting) * 60
  const line = curve([
    [start.x, start.y],
    [start.x + (x - start.x) * 0.12 + seat.side * Math.min(40, far * 0.1), start.y + (y - start.y) * 0.2],
    [start.x + (x - start.x) * 0.6, start.y + (y - start.y) * 0.55],
    [x + wide * 1.6, y + wide * 0.5],
    [x, y],
  ])
  const out = wing(start, there, line, time)
  const back = passage(there, seat, time)
  const caring = (ms: number): Stance => ({
    ...there,
    nod: reading(care.nod, ms),
    tilt: reading(care.tilt, ms),
    flick: reading(care.flick, ms),
  })
  const at = (ms: number) => {
    if (ms < time) return out(ms)
    if (ms < time + stay) return caring(ms - time)
    return ms < 2 * time + stay ? back.at(ms - time - stay) : start
  }
  return { time: 2 * time + stay, seat, flying: true, at }
}
/** It comes from the first screen already in the air, keeps its speed and swoops down to the portrait. */
export function arrival(from: Stance, time = 2500): Motion {
  const end = rest(home)
  const back = end.x - from.x > 160
  const ways = { x: [from.x, from.x - 70, end.x + 130, end.x], y: [from.y, from.y - 60, end.y - 150, end.y] }
  const at = (axis: 'x' | 'y', t: number) => {
    const [a = 0, b = 0, c = 0, d = 0] = ways[axis]
    const u = 1 - t
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
  }
  const pose = (ms: number): Stance => {
    const linear = clamp(ms / time)
    const t = 0.6 * linear * (1 - linear) ** 2 + smooth(linear)
    if (linear === 1) return end
    const fold = Math.min(1, (1 - t) * 12)
    const [x, y] = [at('x', t), at('y', t)]
    const [nx, ny] = [at('x', Math.min(1, t + 0.02)), at('y', Math.min(1, t + 0.02))]
    const climb = clamp((Math.atan2(y - ny, Math.abs(nx - x) + 4) * 90) / Math.PI, -26, 30)
    const settle = Math.min(1, t * 7)
    const beat = Math.cos(2 * Math.PI * (9 * t - 2.5 * t * t))
    return {
      ...end,
      x,
      y,
      lift: fold * (0.25 + (0.62 - 0.25 * Math.sin(Math.PI * t)) * beat),
      tilt: (from.tilt * (1 - settle) + climb * settle) * fold,
      size: from.size + (resting - from.size) * t,
      turn: back ? 1 - 2 * smooth((t - 0.1) * 12) * smooth((1 - t) * 12) : 1,
    }
  }
  return { time, seat: home, flying: true, at: pose }
}
