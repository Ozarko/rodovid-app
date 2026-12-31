import type { Arm, Sway } from './sway.ts'

/** Where the points of a cord live. */
export const world = 0
export const fixed = 1
export const page = 2
export type Spot = readonly [x: number, y: number]
/** Where a twig sits: on which bough, how far along it, and which fork of its shoot it is. */
export interface Perch {
  bough: string
  at: number
  shoot: string
  /** `a` and `b` name the forks from the bough outwards, `l` is a leaf. */
  fork: string
}
export interface Cord {
  key: string
  points: Spot[]
  /** Lightness along the cord, 1 when missing. */
  shade?: number[]
  /** How the cord moves in the air, still when missing. */
  sway?: Sway | undefined
  color: string
  /** In scene units for the world, in pixels elsewhere. */
  width: number
  space: typeof world | typeof fixed | typeof page
  root?: boolean | undefined
  perch?: Perch | undefined
  /** This end is only a point on a bough. The other end shrinks into its own place on the bough, given here. */
  bud?: Spot | undefined
  /** The ring around the portrait that opens a story. It stays with the portrait on the way. */
  heart?: boolean | undefined
}
export interface Pair {
  from: Cord
  to: Cord
  /** From 0 to 1: when it leaves. A twig leaves together with its bough. */
  order?: number
}
export function along<T>(list: readonly T[], f: number, mix: (a: T, b: T, t: number) => T): T {
  const at = f * (list.length - 1)
  const i = Math.min(list.length - 1, Math.floor(at))
  const a = list[i] as T
  return mix(a, list[Math.min(list.length - 1, i + 1)] ?? a, at - i)
}
/** One of `count` even steps along a list. */
export function step<T>(list: readonly T[], i: number, count: number, mix: (a: T, b: T, t: number) => T): T {
  return list.length === count ? (list[i] as T) : along(list, i / (count - 1), mix)
}
export const number = (a: number, b: number, t: number) => a + (b - a) * t
export const spot = (a: Spot, b: Spot, t: number): Spot => [number(a[0], b[0], t), number(a[1], b[1], t)]
export const still: Arm = [0, 0, 0, 0]
/** The cord lies where it lay, but none of it is left: it was drawn out like a thread, or is not drawn in yet. */
export const drawnOut = (cord: Cord): Cord => ({ ...cord, width: -cord.width })
/** The order of a drawn thread whose last point is the one that holds. */
export const backwards = 2
/** The part of a cord that is still there while it is drawn out. */
export function rest(cord: Cord, part: number, back = false): Cord {
  const cut = <T>(list: T[]) => {
    const count = Math.max(2, Math.ceil(list.length * part))
    return back ? list.slice(-count) : list.slice(0, count)
  }
  const { points, shade, sway } = cord
  return {
    ...cord,
    points: cut(points),
    ...(shade && { shade: cut(shade) }),
    ...(sway && { sway: { ...sway, arms: cut(sway.arms) } }),
  }
}
export const isFurled = ({ points, width }: Cord) =>
  width < 0 || points.every(([x, y]) => x === points[0]?.[0] && y === points[0][1])
/** The whole cord drawn into one point. */
export const furled = (cord: Cord, at: Spot = cord.points[0] ?? [0, 0], sway = cord.sway): Cord => ({
  ...cord,
  points: cord.points.map(() => at),
  sway,
})
