import type { Node } from './graph'
import { radius, type Point } from './layout.ts'

export interface Frame {
  k: number
  x: number
  y: number
}
/** What lies over the tree: the header above and the buttons below. */
export interface Room {
  top: number
  bottom: number
}
/** Farther than this a face is too small for a finger. */
const least = 0.3
const most = 0.8
/** Half of a face beside the edge, and the words above it, in dots of the screen. A name there moves inwards by itself. */
const words = { aside: 26, above: 66 }

/**
 * A phone opens on the chosen person with the closest family around: partners first, then children, then parents.
 * Whoever stands too far to fit is left beyond the edge.
 */
export function kinFrame(points: Point[], { partners, children, parents }: Node, { w, h }: { w: number; h: number }, room: Room): Frame {
  const free = { w: w - words.aside * 2, h: h - room.top - room.bottom - words.above }
  const box = { left: 0, right: 0, top: 0, bottom: 0 }
  const fit = ({ left, right, top, bottom }: typeof box) =>
    Math.min(most, free.w / Math.max(1, right - left), free.h / (bottom - top + radius * 2))
  for (const kin of [partners, children, parents]) {
    const group = points.filter(({ p }) => kin.has(p.id)).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
    for (const { x, y } of group) {
      const wider = {
        left: Math.min(box.left, x),
        right: Math.max(box.right, x),
        top: Math.min(box.top, y),
        bottom: Math.max(box.bottom, y),
      }
      if (fit(wider) >= least) Object.assign(box, wider)
    }
  }
  const k = fit(box)
  const shift = (room.top + words.above - room.bottom) / 2
  return { k, x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 - shift / k }
}
