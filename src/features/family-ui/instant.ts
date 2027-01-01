import { spread, type sliding } from './wind.ts'
import { along, backwards, number, rest, spot, type Cord, type Pair, type Spot } from './yarn.ts'

// Where a cord is at one moment of a flight. The shader knows the same rules.

export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
export const clamp = (n: number) => Math.min(1, Math.max(0, n))
/** The time of one cord. Cords leave one after another when the flight is staggered. */
export const ownTime = (t: number, order: number, stagger: number) =>
  clamp((t - (order >= backwards ? order - backwards : Math.max(0, order)) * spread * stagger) / (1 - spread * stagger))
const glide = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t))
/** Where the tail and the head of a sliding thread are. */
export const reach = ({ gone, here }: { gone: number; here: number }, t: number, { from, head, tail, till }: typeof sliding) =>
  [here * glide((t - tail) / (till - tail)), gone + (1 - gone) * glide((t - from) / (head - from))] as const

/** What is seen of a thread that is drawn out or in. */
function parted({ from, to, order }: Pair, t: number, [out, into, fall, bud]: number[] = []) {
  const back = (order ?? 0) >= backwards
  if (to.width < 0) return rest(from, 1 - ease(clamp(t / ((from.sway ? fall : out) ?? 1))), back)
  const begin = (to.sway ? bud : into) ?? 0
  return rest(to, ease(clamp((t - begin) / (1 - begin))), back)
}
const between = (from: Cord, to: Cord, m: number): Cord => {
  const count = Math.max(2, from.points.length, to.points.length)
  const points = Array.from({ length: count }, (_, i) =>
    spot(along<Spot>(from.points, i / (count - 1), spot), along<Spot>(to.points, i / (count - 1), spot), m),
  )
  return { ...(to.width ? to : from), points, width: number(from.width, to.width, m) }
}
/** What is seen of a twig that hides in its bough or comes out of it. It stays in the view of that bough. */
const tucking = ({ from, to }: Pair, t: number, [, , fall = 1, bud = 0]: number[]) =>
  between(from, to, ease(clamp(to.width ? (t - bud) / (1 - bud) : t / fall)))
/** Whether a pair stays where it lies and is only drawn out, drawn in or hidden. */
export const resting = ({ from, to }: Pair) => to.width <= 0 || from.width <= 0
/** What is seen of a cord that does not travel. */
export const remains = (pair: Pair, t: number, times: number[]) =>
  (pair.to.width && pair.from.width ? parted : tucking)(pair, t, times)
/** Where the portrait is on the screen while it flies. */
export const flying = () => document.querySelector('.face[data-flying]')?.getBoundingClientRect()
/** How far a point has come on the straight way from one place to another. */
export function come([x, y]: Spot, [ax, ay]: Spot, [bx, by]: Spot) {
  const [dx, dy] = [bx - ax, by - ay]
  const length = dx * dx + dy * dy
  return length < 1 ? 1 : clamp(((x - ax) * dx + (y - ay) * dy) / length)
}
/** The middle of a ring. Its last point is its first one again. */
export function middle({ points }: Cord): Spot {
  const open = points.slice(1)
  const mean = (axis: 0 | 1) => open.reduce((sum, point) => sum + point[axis], 0) / open.length
  return [mean(0), mean(1)]
}
const near = (a: Spot | undefined, b: Spot | undefined) =>
  Math.hypot((a?.[0] ?? NaN) - (b?.[0] ?? NaN), (a?.[1] ?? NaN) - (b?.[1] ?? NaN)) < 0.5
/** Whether two cords look the same, so there is nothing to redraw. */
export function alike(a: Cord, b: Cord | undefined) {
  if (a.color !== b?.color || a.space !== b.space || a.points.length !== b.points.length) return false
  return a.points.every((p, i) => near(p, b.points[i]))
}
/** Whether anything of a cord on the screen can be seen. A thread that is drawn out to its last bit cannot. */
export function inSight({ points }: Cord, w: number, h: number) {
  const [first, last] = [points[0], points.at(-1)]
  if (!first || !last || (points.length < 3 && near(first, last))) return false
  return points.some(([x, y]) => x > 0 && y > 0 && x < w && y < h)
}
