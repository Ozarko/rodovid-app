import { zoomTransform } from 'd3'
import { useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import type { Point } from './layout'
import { flightTime, together } from './pace'

type Field = React.RefObject<HTMLDivElement | null>
const curve = `cubic-bezier(${together.join(', ')})`

/** Those who are not on the new cloth stay behind on the old one and fade while the view leaves them. */
function farewell(el: HTMLElement, spots: Map<string, HTMLElement>, gone: Point[], origin: Point) {
  const layer = el.querySelector<HTMLElement>('.gone')
  if (!layer) return
  const camera = zoomTransform(el)
  const { clientWidth = 0, clientHeight = 0 } = el.parentElement ?? {}
  const near = ({ x, y }: Point) => {
    const [left, top] = camera.apply([x - origin.x, y - origin.y])
    return Math.abs(left) < clientWidth / 2 + 200 && Math.abs(top) < clientHeight / 2 + 200
  }
  const copies = gone.filter(near).flatMap(({ p }) => {
    const copy = spots.get(p.id)?.cloneNode(true)
    if (!(copy instanceof HTMLElement)) return []
    copy.querySelectorAll('[data-person]').forEach((person) => {
      person.removeAttribute('data-person')
    })
    return [copy]
  })
  layer.getAnimations().forEach((animation) => {
    animation.cancel()
  })
  layer.replaceChildren(...copies)
  layer.style.translate = `${String(-origin.x)}px ${String(-origin.y)}px`
  layer.animate([{ opacity: 1 }, { opacity: 0 }], { duration: flightTime(origin.x, origin.y) * 0.5, easing: 'cubic-bezier(0.3, 0, 1, 1)' })
    .onfinish = () => {
    layer.replaceChildren()
  }
}
/** When the cloth is woven anew, people who stay on it glide to their new places together with their threads. */
export function useGlide(field: Field, points: Point[], here: Point[], id: string) {
  const previous = useRef(new Map<string, Point>())
  const spots = useRef(new Map<string, HTMLElement>())
  const still = useReducedMotion()
  useLayoutEffect(() => {
    const before = previous.current
    const el = field.current
    previous.current = new Map(points.map((point) => [point.p.id, point]))
    const origin = before.get(id)
    if (still || !origin || !el) return
    const span = flightTime(origin.x, origin.y)
    const gone = [...before.values()].filter(({ p }) => !previous.current.has(p.id))
    if (gone.length) farewell(el, spots.current, gone, origin)
    el.querySelectorAll<HTMLElement>('[data-person]').forEach((button) => {
      const key = button.dataset.person ?? ''
      const old = before.get(key)
      const now = previous.current.get(key)
      if (!old || !now) return
      const dx = old.x - origin.x - now.x
      const dy = old.y - origin.y - now.y
      if (Math.abs(dx) + Math.abs(dy) < 1 || !button.parentElement) return
      button.parentElement.animate(
        [{ transform: `translate(${String(dx)}px, ${String(dy)}px)` }, { transform: 'none' }],
        { duration: span, easing: curve },
      )
    })
  }, [field, points, id, still])
  // Remembered after the glide: by then those who left are no longer on the page.
  useLayoutEffect(() => {
    const found = field.current?.querySelectorAll<HTMLElement>('[data-person]') ?? []
    spots.current = new Map(
      [...found].flatMap((person) => (person.parentElement ? [[person.dataset.person ?? '', person.parentElement]] : [])),
    )
  }, [field, here])
}
