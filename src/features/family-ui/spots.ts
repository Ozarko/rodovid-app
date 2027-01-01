import type { Spot } from './errands'
import { perchFor } from './nesting'
import type { Motion } from './perching'
import { clamp, drawn, rest, smooth, type Seat, type Side, type Stance } from './stance'

/** The swallow is this many units long from beak to tail. */
const long = 80
const measure = (bird: SVGGElement) => (bird.parentElement as SVGGElement | null)?.getScreenCTM()
/** The name of the generation and the paper under it lie over the top of the tree. A swallow sitting there would be covered. */
function lidOf() {
  const [rail, era] = ['.rail', '.explore .era'].map((name) => document.querySelector(name)?.getBoundingClientRect())
  return Math.max(rail?.bottom ?? 0, era ? era.top + 32 : 0)
}
/** Whether its place is on the screen, clear of the menu above and of the bar below on a phone. */
export function inSight(bird: SVGGElement, seat: Seat, spare = 0) {
  const map = measure(bird)
  if (!map) return false
  const { x, y } = new DOMPoint(rest(seat).x, rest(seat).y).matrixTransform(map)
  const top = lidOf() + 14 + spare
  const bottom = innerHeight - (innerWidth <= 850 ? 62 : 8) - spare
  return x > 10 + spare && x < innerWidth - 10 - spare && y > top && y < bottom
}
/** The camera runs ahead to the next person. The swallow sets off from where it is on the screen, so it never falls behind the edge. */
export function kept(bird: SVGGElement, from: Stance, way: Motion): Motion {
  let start: DOMPoint | undefined
  return {
    ...way,
    at: (ms) => {
      const [now, map] = [way.at(ms), measure(bird)]
      if (!map) return now
      start ??= new DOMPoint(from.x, from.y).matrixTransform(map)
      const here = start.matrixTransform(map.inverse())
      const left = 1 - smooth(ms / way.time)
      return { ...now, x: now.x + (here.x - from.x) * left, y: now.y + (here.y - from.y) * left }
    },
  }
}
/** As high as it may fly without leaving the window. */
export function ceilingOf(bird: SVGGElement) {
  const map = measure(bird)
  return map ? new DOMPoint(0, 26).matrixTransform(map.inverse()).y : undefined
}
const written = (el: Element, box: DOMRect) =>
  [...el.childNodes].some((node) => {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return false
    const range = document.createRange()
    range.selectNodeContents(node)
    return [...range.getClientRects()].some(
      (line) => line.left < box.right && line.right > box.left && line.top < box.bottom && line.bottom > box.top,
    )
  })
/** Nothing that is read or pressed may be under the swallow. */
function free(box: DOMRect, host: Element) {
  const under = new Set<Element>()
  for (let i = 0; i <= 5; i++)
    for (let j = 0; j <= 3; j++) {
      const el = document.elementFromPoint(box.left + (box.width * i) / 5, box.top + (box.height * j) / 3)
      if (!el) return false
      under.add(el)
    }
  return [...under].every(
    (el) => host.contains(el) || !(el.closest('button, input, select, textarea, .rail, .tools, .controls') ?? written(el, box)),
  )
}
const open = ({ top, bottom, left, right, width }: DOMRect) =>
  width >= 36 && top > 96 && bottom < innerHeight && left > 24 && right < innerWidth - 24
function seatOn(host: Element, side: Side, map: DOMMatrix): Spot | undefined {
  const { left, top, width, height } = host.getBoundingClientRect()
  const unit = clamp(width * 0.7, 34, 62) / long
  const round = host.matches('.face')
  const x = left + width / 2 + side * width * (round ? 0.32 : 0.3)
  const y = top + (round ? height * 0.115 : 0) - 11 * unit - 2
  const [beak, tail] = [x - side * 27 * unit, x + side * 53 * unit]
  const box = new DOMRect(Math.min(beak, tail), y - 17 * unit, long * unit, 27 * unit)
  if (box.left < 4 || box.right > innerWidth - 4 || !free(box, host)) return
  const at = new DOMPoint(x, y).matrixTransform(map.inverse())
  return { x: at.x, y: at.y, size: unit / map.a / drawn, turn: side }
}
/** Portraits and pictures in sight on whose edge the swallow finds room. Its own place is not among them. */
export function spotsFor(bird: SVGGElement): Spot[] {
  const map = measure(bird)
  const own = bird.closest('.shot')?.querySelector('.face') ?? document.querySelector('.explore [aria-current] .face')
  if (!map) return []
  return [...document.querySelectorAll('main .face, main .gallery img')]
    .filter((host) => host !== own && open(host.getBoundingClientRect()))
    .flatMap((host) => ([1, -1] as const).flatMap((side) => seatOn(host, side, map) ?? []))
}
/** Where it could fly to now. Looking for room is work, so it is done only before a flight. */
export const afield = (bird: SVGGElement) => [
  ...(perchFor(bird) ? (['visit'] as const) : []),
  ...(spotsFor(bird).length ? (['roam'] as const) : []),
]
