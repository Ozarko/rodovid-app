import { bezier, type Spot } from './strand.ts'

/**
 * A limb goes on the way its stem grew, straight up, and only then bends aside, so the two are one line.
 * The further it reaches, the later it bends: otherwise it would break at the fork. At its end it turns up to the light.
 */
export function limb(from: Spot, to: Spot, lean: number) {
  const dx = to[0] - from[0]
  const rise = from[1] - to[1]
  const wide = flat(dx, rise)
  // However far a child stands, the bend at the fork stays as round as the height allows.
  const aside = Math.sign(dx) * Math.min(Math.abs(dx) * (0.84 - 0.5 * wide), 1.4 * Math.abs(rise))
  return bezier(
    [
      from,
      [from[0], from[1] - rise * (0.5 + 0.3 * wide)],
      [from[0] + aside + lean, to[1] + rise * (0.66 - 0.42 * wide)],
      to,
    ],
    22,
    // A bend needs more points than the long way after it.
    1 + 0.25 * wide,
  )
}
/** From here on a limb of a wide family goes its own way between two rows, and crosses nobody. */
export const faraway = 900
/** Up from the fork, along the free space between the rows and up again to the child. Its lean, from -35 to 35, gives every bough a height of its own. */
export function avenue(from: Spot, to: Spot, lean: number): Spot[] {
  const side = Math.sign(to[0] - from[0])
  const level = to[1] + 150 + lean * 2.5
  const turn: Spot = [from[0] + side * 300, level]
  const end: Spot = [to[0] - side * 260, level]
  return [
    ...bezier([from, [from[0], (from[1] + level) / 2], [from[0] + side * 60, level], turn], 8),
    ...bezier([turn, turn, end, end], 7).slice(1, -1),
    ...bezier([end, [to[0] - side * 50, level], [to[0], (to[1] + level) / 2], to], 8),
  ]
}
/** How flat a limb lies: 0 goes straight up, 1 reaches far aside. */
const flat = (dx: number, rise: number) => Math.min(1, Math.abs(dx) / Math.max(1, Math.abs(rise)) / 4)
/** Where a limb comes to a portrait: from below, or from the nearer side if it lies flat. */
export function foot([sx, sy]: Spot, { x, y }: { x: number; y: number }, far: number): Spot {
  const tilt = 1.05 * flat(sx - x, sy - y - far) * Math.sign(sx - x)
  return [x + Math.sin(tilt) * far, y + Math.cos(tilt) * far]
}
/** How many points a thread spends on winding itself into a ring. */
export const wound = 8
/** How far from the portrait a thread leaves its way and turns into the ring. */
export const slack = 20
interface Nest {
  x: number
  y: number
  /** Where the threads of the ring lie. */
  ring: number
}
/**
 * A thread does not stop at a portrait, it goes on as one of the threads around it. It turns the way it was already
 * going. One that comes straight on turns to the given side, so a bundle parts like hair.
 */
export function lash(path: Spot[], { x, y, ring }: Nest, side: number, random: () => number): Spot[] {
  const from = path.at(-1) ?? [x, y]
  const before = path.at(-2) ?? from
  const size = Math.hypot(from[0] - before[0], from[1] - before[1]) || 1
  const [dx, dy] = [(from[0] - before[0]) / size, (from[1] - before[1]) / size]
  const far = Math.hypot(from[0] - x, from[1] - y) || 1
  const turn = ((from[0] - x) * dy - (from[1] - y) * dx) / far
  const way = Math.abs(turn) > 0.3 ? Math.sign(turn) : side
  const lands = Math.atan2(from[1] - y, from[0] - x) + way * (0.42 + random() * 0.3)
  const at = (angle: number): Spot => [x + Math.cos(angle) * ring, y + Math.sin(angle) * ring]
  const [lx, ly] = at(lands)
  const pull = 15
  const along: Spot = [lx + way * Math.sin(lands) * pull, ly - way * Math.cos(lands) * pull]
  const bend = bezier([from, [from[0] + dx * 9, from[1] + dy * 9], along, [lx, ly]], wound - 3)
  const rest = Array.from({ length: 3 }, (_, i) => at(lands + way * 0.13 * (i + 1)))
  return [...path, ...bend.slice(1), ...rest]
}
/** The same for the other end. */
export const lashed = (path: Spot[], nest: Nest, side: number, random: () => number) =>
  lash([...path].reverse(), nest, side, random).reverse()
