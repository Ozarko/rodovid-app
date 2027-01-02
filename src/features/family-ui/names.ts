import type { Node } from './graph'
import type { Room } from './kinframe'
import { radius, type Point } from './layout.ts'

/** From farther away than this faces are dots, and a name is one line. Nearer, every word has its own line. */
export const dots = 0.28
/** The height of a line of a name, in dots of the screen. */
export const line = 16
const gap = 5
interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
const clash = (a: Box, b: Box) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + 1 && b.top < a.bottom + 1

/** The chosen person is 0, then come the closest family, the beginnings of the roots, and everybody else. */
function rankOf({ p, near }: Point, current: Node, here: Set<string>) {
  if (p.id === current.id) return 0
  if (current.partners.has(p.id)) return 1
  if (current.parents.has(p.id) || current.children.has(p.id)) return 2
  if (!near) return 5
  return [...p.parents].some((id) => here.has(id)) ? 4 : 3
}
/** Among dots only the closest and the roots are named. The oldest roots come first, and of all the others the nearest. */
function inTurn(points: Point[], current: Node, k: number) {
  const here = new Set(points.map(({ p }) => p.id))
  return points
    .map((point) => ({ point, rank: rankOf(point, current, here), far: Math.hypot(point.x, point.y) }))
    .filter(({ rank }) => k >= dots || rank < 4)
    .sort((a, b) => a.rank - b.rank || (a.rank === 3 ? b.far - a.far : a.far - b.far))
    .map(({ point }) => point)
}
export interface Screen {
  w: number
  h: number
  room: Room
  /** How wide some words are, in dots of the screen. */
  width: (text: string, chosen: boolean) => number
}
interface Camera {
  k: number
  x: number
  y: number
}
/** Where a name would lie, moved from the edge of the screen. Nowhere, if its face is out of sight. */
function boxOf({ p, ...at }: Point, chosen: boolean, { k, x, y }: Camera, { w, h, room, width }: Screen) {
  const words = k < dots || chosen ? [p.display_name] : p.display_name.split(/\s+/)
  const half = Math.max(...words.map((word) => width(word, chosen))) / 2
  const face = at.x * k + x
  const bottom = (at.y - radius) * k + y
  // The chosen person also has the years and the way to the story there.
  const top = bottom - words.length * line - (chosen && k >= dots ? 58 : 2)
  if (Math.abs(face) > w / 2 || top < room.top - h / 2 || bottom > h / 2 - room.bottom) return
  const side = w / 2 - 6
  const middle = Math.min(side - half, Math.max(half - side, face))
  return { left: middle - half, right: middle + half, top, bottom, aside: Math.round(middle - face) }
}
/** How far the chosen name may leave its face. */
const yielding = 40
/** The chosen name is the largest one. It steps aside, so that the partner beside it can be named too. */
function stepAside(chosen: Box & { aside: number }, others: Box[], w: number) {
  for (const other of others) {
    if (!clash(chosen, other)) continue
    const right = other.left + other.right < chosen.left + chosen.right
    const by = right ? other.right + gap - chosen.left : other.left - gap - chosen.right
    const [left, end, aside] = [chosen.left + by, chosen.right + by, Math.round(chosen.aside + by)]
    if (Math.abs(aside) <= yielding && left >= -w / 2 && end <= w / 2) Object.assign(chosen, { left, right: end, aside })
  }
  return chosen
}
/**
 * Whose names have room on a small screen, and how far each is moved from its face to stay on it.
 * The camera is measured from the middle of the screen, as the tree itself is.
 */
export function named(points: Point[], current: Node, camera: Camera, screen: Screen) {
  const shown = new Map<string, number>()
  const busy: Box[] = []
  for (const point of inTurn(points, current, camera.k)) {
    const chosen = point.p.id === current.id
    const box = boxOf(point, chosen, camera, screen)
    if (box && chosen) {
      const beside = points.filter(({ p }) => current.partners.has(p.id))
      stepAside(box, beside.flatMap((one) => boxOf(one, false, camera, screen) ?? []), screen.w)
    }
    if (!box || busy.some((other) => clash(box, other))) continue
    busy.push(box)
    shown.set(point.p.id, box.aside)
  }
  return shown
}
