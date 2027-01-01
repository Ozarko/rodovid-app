import { destination, type View } from './scene'
import { unit } from './branches'
export interface Eye {
  x: number
  y: number
  scale: number
}
export interface Lens extends Eye {
  ink: number
}
interface Room {
  w: number
  h: number
  clear: number
}
/** On a phone the words stand under the tree, not beside it. */
export const narrow = (w: number) => w <= 780
/** The buttons of the first screen lie over its top. */
const lid = 58
/** How the first screen frames its tree. On a phone the crown and the knot fill the room above the words. */
export function homeFor(w: number, h: number, room = h): Lens {
  if (!narrow(w)) {
    const scale = Math.min(w / 1780, h / 894)
    return { x: 450 - (w * 0.16) / scale, y: 394, scale, ink: 1 }
  }
  const alone = room >= h
  const scale = Math.min(w / (alone ? 860 : 900), Math.max(120, (alone ? h * 0.7 : room) - lid) / 680)
  // From the highest twig to the knot. Without words the tree stands a little above the middle.
  const middle = alone ? h * 0.42 : (lid + room) / 2
  return { x: 450, y: 350 + (h / 2 - middle) / scale, scale, ink: 1 }
}
/** The threads reach past the screen: how far to the left, to the right and down. */
export function reach(home: Lens, w: number, h: number): [number, number, number] {
  const [left, top] = [home.x - w / (2 * home.scale), home.y - h / (2 * home.scale)]
  return [left - 30, left + w / home.scale + 30, top + h / home.scale + 40]
}
export function target(view: View, { w, h, clear }: Room, home: Lens): Lens {
  const mode = destination(view)
  if (mode === 'canopy') return home
  let scale = home.scale
  let { x, y } = home
  const el = view.anchor
  if (mode === 'tree' && el) {
    const m = el.querySelector<SVGGElement>('g[data-cloth]')?.getScreenCTM()
    if (m) {
      if (m.a <= 0) return home
      scale = m.a / unit
      x = 428 + (w / 2 - m.e) / scale
      y = 244 + (h / 2 - m.f) / scale
    }
    return { x, y, scale, ink: 0 }
  }
  return mode === 'tree' ? { x, y, scale, ink: 0 } : beside(w, h, clear)
}
/** On every other page the tree stands beyond the text, and its roots go under the fold. */
function beside(w: number, h: number, clear: number): Lens {
  const scale = h / 760
  // Its longest twig ends short of the frame around the text.
  const foot = Math.max(w * 0.86, clear + 535 * scale)
  // A phone has no room beside the text, so the tree is only a hint there.
  return { x: 450 - (foot - w / 2) / scale, y: 540 - h / 2 / scale, scale, ink: w > 1100 ? 0.6 : 0.06 }
}
/** The view on its way from one place to another. Distance changes evenly for the eye. */
export function between<T extends Eye>(a: T, b: T, f: number): T {
  const mix = (from: number, to: number) => from + (to - from) * f
  const scale = Math.exp(mix(Math.log(a.scale), Math.log(b.scale)))
  return { ...b, x: mix(a.x, b.x), y: mix(a.y, b.y), scale }
}
