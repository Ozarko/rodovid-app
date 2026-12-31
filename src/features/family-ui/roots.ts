import type { Vector3 } from 'three'
import { scatter } from './sway'
import type { Knot } from './weave'
import type { Perch } from './yarn'

/** Beside the words the roots run out to both edges of the screen. */
export function roots(
  [root, edge, bottom, lane]: [number, number, number, number],
  [j, phase, offset]: [number, number, number],
  jitter: number,
): Knot[] {
  if (j >= 6)
    return [
      [450 + root * (lane * 1.6 - 60), bottom],
      [450 + root * (lane * 0.7 - 45), 680 + (bottom - 680) * 0.44],
      [450 + root * (lane * 0.46 - 33), 682 + offset, 12],
      [445 + offset + root * 16, 627, -10],
      [450 + offset + root * 24, 588],
      [450 + offset + 34 * Math.sin(phase), 552, 24 * Math.cos(phase)],
      [449 + offset + 30 * Math.sin(phase + 2), 496, 24 * Math.cos(phase + 2)],
    ]
  return [
    [edge, 590 + lane + jitter * Math.max(180, bottom - 650)],
    [450 + root * 345, 660 + lane * 0.8 + Math.max(0, bottom - 900) * 0.18 + Math.sin(phase) * 35],
    [450 + root * 205, 686 + offset + 40 * Math.sin(phase * 2 + root * 0.6), 12 * Math.cos(phase * 2)],
    [450 + root * 112, 624 + offset - 31 * Math.sin(phase * 2), -12 * Math.cos(phase * 2)],
    [450 + root * 56, 600 + offset * 0.6],
    [450 + offset + 34 * Math.sin(phase), 552, 24 * Math.cos(phase)],
    [449 + offset + 30 * Math.sin(phase + 2), 496, 24 * Math.cos(phase + 2)],
  ]
}
const main = 15
/** Under the knot the strands part into main roots that fan out, wander, and let go of one another on the way. */
export function spreading(strand: number, [phase, offset]: [number, number], spread: number): Knot[] {
  const n = (strand * 7) % main
  const place = (strand * 7 - n) / main
  const chance = (salt: number) => scatter(n + 1, salt)
  const angle = ((n / (main - 1)) * 2 - 1) * 1.36 + (chance(3) - 0.5) * 0.12
  const length = spread * (0.72 + 0.4 * chance(5)) * (0.8 + 0.2 * scatter(strand + 1, 7))
  const at = (u: number, side: number): Knot => {
    // A root leaves the trunk steeply and only then turns outwards.
    const a = angle * (0.62 + 0.38 * u)
    const aside = (place % 5) - 2
    const drift = aside * (4 + 46 * u * u) + side * (chance(11 + side) - 0.5) * 130 * u
    const [x, y] = [Math.sin(a), Math.cos(a)]
    return [450 + x * length * u + y * drift, 604 + y * length * u - x * drift, 10 * Math.sin(phase + u * 5)]
  }
  return [
    at(1, 1),
    at(0.62, -1),
    at(0.32, 1),
    at(0.12, -1),
    [450 + offset * 0.8 + Math.sin(angle) * 34, 592 + Math.abs(offset) * 0.4],
    [450 + offset + 34 * Math.sin(phase), 552, 24 * Math.cos(phase)],
    [449 + offset + 30 * Math.sin(phase + 2), 496, 24 * Math.cos(phase + 2)],
  ]
}
type Look = [size: number, start: number, end: number, steps: number]
type Draw = (knots: Knot[], look: Look, perch: Perch) => unknown
/** Where a strand becomes a bough, see `fork` in the loom. */
const trunk = 66
/** Fine roots leave the main ones, as twigs leave a bough. */
export function rootlets(line: Vector3[], [arm, strand]: [number, number], draw: Draw) {
  if ((arm + strand) % 3) return
  for (let k = 5; k <= 50; k += 5) {
    const [p, next] = [line[k], line[k - 1]]
    if (!p || !next) continue
    const chance = (salt: number) => scatter(p.x + salt, p.y)
    const side = chance(1) < 0.5 ? -1 : 1
    const grow = (from: Knot, a: number, length: number, name: string) => {
      const [x, y] = from
      const bend = side * length * 0.16
      const [dx, dy] = [Math.cos(a), Math.sin(a)]
      const tip: Knot = [x + dx * length, y + dy * length]
      const time = 0.03 + (0.7 * k) / 132
      draw([from, [x + (dx * length) / 2 - dy * bend, y + (dy * length) / 2 + dx * bend], tip], [0.95, time, time + 0.08, 7], {
        bough: `ground${String(arm)}|${String(strand)}`,
        at: (trunk - k) / trunk,
        shoot: `ground${String(arm)}~${String(strand)}~${String(k)}`,
        fork: name,
      })
      return tip
    }
    const along = Math.atan2(next.y - p.y, next.x - p.x)
    const length = 46 + 84 * chance(2)
    const tip = grow([p.x, p.y], along + side * (0.45 + 0.5 * chance(3)), length, 't')
    grow(tip, along + side * 0.2, length * 0.6, 'ta')
    grow(tip, along + side * (0.9 + 0.4 * chance(4)), length * 0.5, 'tb')
  }
}
