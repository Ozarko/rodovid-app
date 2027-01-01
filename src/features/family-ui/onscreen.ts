import type { ZoomTransform } from 'd3'
import { startTransition, useLayoutEffect, useMemo, useState } from 'react'
import { many, radius, type Point } from './layout.ts'

/** From farther away than this a face is a dot, and the rings of the threads show everybody. */
const distant = (w: number) => (w < 700 ? 0.15 : 0.25)
/** People a little beyond the screen are ready before the camera comes to them. A phone has no strength to spare. */
const margin = (w: number) => (w < 700 ? 130 : 320)
interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
/** The part of the tree on the screen, in large steps, so that a moving camera seldom changes it. */
function boxOf({ x, y, k }: ZoomTransform, { clientWidth: w, clientHeight: h }: Element): Box | undefined {
  if (k < distant(w)) return undefined
  const spare = margin(w)
  const step = spare / k
  const low = (n: number) => Math.floor((n - spare) / k / step) * step
  const high = (n: number) => Math.ceil((n + spare) / k / step) * step
  return { left: low(-w / 2 - x), right: high(w / 2 - x), top: low(-h / 2 - y), bottom: high(h / 2 - y) }
}
const same = (a: Box | undefined, b: Box | undefined) => a === b || (!!a && !!b && String(Object.values(a)) === String(Object.values(b)))

const holds = (box: Box, { x, y }: { x: number; y: number }) =>
  x > box.left - radius && x < box.right + radius && y > box.top - radius && y < box.bottom + radius

/** On a phone even a small family is mostly out of sight, and drawing it all holds up every touch. */
const few = 24
const isPhone = () => innerWidth < 700
/** What a phone shows around the chosen person. The camera ends every flight there. */
export function aroundChosen(w: number, h: number): Box {
  const [x, y] = [w / 1.6 + margin(w), h / 1.6 + margin(w)]
  return { left: -x, right: x, top: -y, bottom: y }
}
interface Look {
  /** Undefined from so far that faces are dots. */
  box: Box | undefined
  /** Everything was measured from this person then. */
  from: string | undefined
}
/** Who is in sight of a phone. When another person is chosen, the camera is still where the last one was. */
export function inReach(points: Point[], { box, from }: Look, around: Box) {
  if (!box) return points.filter(({ near }) => near)
  const last = points.find(({ p }) => p.id === from) ?? { x: 0, y: 0 }
  return points.filter((point) => holds(around, point) || holds(box, { x: point.x - last.x, y: point.y - last.y }))
}
/** Who is drawn with a face. In a small family on a large screen that is everybody. */
export function useSight(field: React.RefObject<HTMLElement | null>, points: Point[], here: Point[]) {
  const [phone] = useState(isPhone)
  const [around] = useState(() => aroundChosen(innerWidth, innerHeight))
  const [look, turn] = useState<Look>({ box: phone ? around : undefined, from: undefined })
  const crowd = points.length > (phone ? few : many)
  useLayoutEffect(() => {
    const el = field.current
    const stage = el?.parentElement
    if (!el || !stage || !crowd) return
    const follow = (event: Event) => {
      const box = boxOf((event as CustomEvent<ZoomTransform>).detail, stage)
      const from = el.querySelector<HTMLElement>('[data-person][aria-current]')?.dataset.person
      startTransition(() => {
        turn((now) => (now.from === from && same(now.box, box) ? now : { box, from }))
      })
    }
    el.addEventListener('lens', follow)
    return () => {
      el.removeEventListener('lens', follow)
    }
  }, [field, crowd])
  return useMemo(() => {
    if (!crowd) return here
    if (phone) return inReach(here, look, around)
    return here.filter((point) => point.near || (!!look.box && holds(look.box, point)))
  }, [crowd, here, look, phone, around])
}
