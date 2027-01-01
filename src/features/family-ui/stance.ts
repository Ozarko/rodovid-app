import { radius } from './layout.ts'

/** Everything that can move on the swallow. It is drawn from these numbers alone. */
export interface Stance {
  x: number
  y: number
  size: number
  /** 1 faces left, -1 faces right. In between it is turning towards the viewer. */
  turn: number
  tilt: number
  lift: number
  /** The head: lowered below zero, turned back at -1, stretched forward by `crane`. */
  nod: number
  look: number
  crane: number
  flick: number
  puff: number
  shut: number
  /** The loose thread in its beak: how visible, how far it follows the beak, how much it stands off. */
  thread: number
  pull: number
  slack: number
}
export type Side = 1 | -1
/** A place on the threads around the portrait. The angle is counted from its side to its top. */
export interface Seat {
  side: Side
  angle: number
  /** Beside a large portrait the swallow is drawn smaller than the rest of the picture. */
  scale?: number
}
/** The middle of the swallow is this far above the thread on which it stands. */
const tall = 12
const [right, above] = [radius * 0.86, radius * 0.62 + tall]
const ring = Math.hypot(right, above)
export const home: Seat = { side: 1, angle: Math.atan2(above, right) }
/** The swallow is as small beside its people as it was in the nest. */
export const resting = 0.74
export const drawn = 0.92

export const clamp = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n))
export function smooth(n: number) {
  const t = clamp(n)
  return t * t * (3 - 2 * t)
}
export function rest({ side, angle, scale = 1 }: Seat): Stance {
  return {
    x: side * ring * Math.cos(angle),
    y: tall * (1 - scale) - ring * Math.sin(angle),
    size: resting * scale,
    turn: side,
    tilt: 0,
    lift: 0,
    nod: 0,
    look: 1,
    crane: 0,
    flick: 0,
    puff: 0,
    shut: 0,
    thread: 0,
    pull: 0,
    slack: 0,
  }
}
/** It looks at something that is so far from it. What is behind makes it turn its head. */
export function gazing(seat: Seat, dx: number, dy: number): Stance {
  const behind = dx * seat.side > 4
  const up = clamp((Math.atan2(-dy, Math.abs(dx) + 12) * 180) / Math.PI, -42, 24)
  return { ...rest(seat), look: behind ? -0.9 : 1, nod: behind ? -up - 16 : up, tilt: up * 0.12 }
}
export function mix(a: Stance, b: Stance, t: number): Stance {
  const now = { ...b }
  for (const key of Object.keys(b) as (keyof Stance)[]) now[key] = a[key] + (b[key] - a[key]) * t
  return now
}
type Spot = readonly [number, number]
export const neck: Spot = [-11, -6]
const turned = ([x, y]: Spot, degrees: number): Spot => {
  const a = (degrees * Math.PI) / 180
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
}
/** Where a point of the drawing is on the tree. */
export function placed(stance: Stance, spot: Spot): Spot {
  const [x, y] = turned(spot, stance.tilt)
  const scale = drawn * stance.size
  return [stance.x + x * scale * stance.turn, stance.y + y * scale]
}
export function beak(stance: Stance): Spot {
  const [x, y] = turned([-16 * stance.look, 0], stance.nod)
  return placed(stance, [neck[0] - stance.crane + x, neck[1] + y])
}
/** Middle of the threads that are wound around the portrait. */
const wound = radius + 5
const span = 0.42
/** The one thread it plays with lies on the others, until the beak lifts it. */
export function strand(stance: Stance, seat: Seat) {
  const [bx, by] = beak(rest(seat))
  const angle = Math.atan2(-by, bx * seat.side)
  const on = (a: number, far = wound): Spot => [seat.side * far * Math.cos(a), -far * Math.sin(a)]
  const [tx, ty] = beak(stance)
  const [lx, ly] = on(angle, wound + stance.slack * 9)
  const middle: Spot = [lx + (tx - lx) * stance.pull, ly + (ty - ly) * stance.pull]
  const reach = (4 / 3) * Math.tan(span / 4) * wound
  const along = ([x, y]: Spot, a: number, way: number) =>
    `${(x - seat.side * Math.sin(a) * reach * way).toFixed(2)} ${(y - Math.cos(a) * reach * way).toFixed(2)}`
  const [from, to] = [on(angle - span), on(angle + span)]
  const at = ([x, y]: Spot) => `${x.toFixed(2)} ${y.toFixed(2)}`
  return (
    `M${at(from)}C${along(from, angle - span, 1)} ${along(middle, angle, -1)} ${at(middle)}` +
    `C${along(middle, angle, 1)} ${along(to, angle + span, -1)} ${at(to)}`
  )
}
