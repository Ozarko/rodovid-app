import { zoomIdentity, zoomTransform } from 'd3'
import { useLayoutEffect, useMemo } from 'react'
import Lenis from 'lenis'
import { cancelFrame, frame, useReducedMotion } from 'motion/react'
import type { Point } from './layout'

/** Lenis gives weight to a wheel. A phone has none, and there it would only measure the page over and over. */
export const wheeled = () => matchMedia('(any-hover: hover)').matches
type Transform = typeof zoomIdentity
/** The path of the family line: the middle of the chosen person's close kin in every generation. */
export function spineOf(points: Point[]) {
  const rows = new Map<number, Point[]>()
  for (const point of points) if (point.near) rows.set(point.generation, [...(rows.get(point.generation) ?? []), point])
  const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length
  return [...rows.values()]
    .map((row) =>
      row[0]?.generation ? { x: mean(row.map(({ x }) => x)), y: mean(row.map(({ y }) => y)) } : { x: 0, y: 0 },
    )
    .sort((a, b) => a.y - b.y)
}
/** Where the family line runs at this height. */
export function along(spine: { x: number; y: number }[], y: number) {
  const next = spine.findIndex((spot) => spot.y >= y)
  const b = spine[next < 0 ? spine.length - 1 : next]
  const a = spine[next < 0 ? spine.length - 1 : Math.max(0, next - 1)]
  if (!a || !b) return 0
  const t = b.y > a.y ? (y - a.y) / (b.y - a.y) : 0
  const eased = t * t * (3 - 2 * t)
  return a.x + (b.x - a.x) * eased
}
type Go = (target: Transform, duration: number) => void
interface Road {
  spine: { x: number; y: number }[]
  top: number
  bottom: number
  height: number
  still: boolean
}
/** Joins the wheel to the camera of the map. */
function journey(el: HTMLDivElement, content: HTMLElement, road: Road, go: Go) {
  const { spine, top, bottom, height } = road
  const wrapper = content.parentElement ?? content
  const lenis = new Lenis({ wrapper, content, lerp: road.still ? 1 : 0.075, wheelMultiplier: 0.9 })
  let travelling = false
  const centre = () => {
    const { x, y, k } = zoomTransform(el)
    return { x: -x / k, y: -y / k, k }
  }
  /** Keeps the scroll where the camera is, so the wheel always starts from what is seen. */
  const follow = () => {
    const { y, k } = centre()
    content.style.height = `${String(height + (bottom - top) * k)}px`
    if (travelling) return
    lenis.resize()
    lenis.scrollTo((y - top) * k, { immediate: true, force: true })
  }
  const advance = () => {
    if (!travelling) return
    const { x, y, k } = centre()
    const next = top + lenis.animatedScroll / k
    if (Math.abs(next - y) * k > 0.05)
      go(zoomIdentity.scale(k).translate(-x - along(spine, next) + along(spine, y), -next), 0)
    else if (!lenis.isScrolling) travelling = false
  }
  const tick = ({ timestamp }: { timestamp: number }) => {
    lenis.raf(timestamp)
    advance()
  }
  const wheel = ({ ctrlKey }: WheelEvent) => {
    travelling = !ctrlKey
  }
  const hand = () => {
    travelling = false
  }
  follow()
  const stop = new AbortController()
  const { signal } = stop
  el.addEventListener('lens', follow, { signal })
  wrapper.addEventListener('wheel', wheel, { passive: true, capture: true, signal })
  wrapper.addEventListener('pointerdown', hand, { signal })
  wrapper.addEventListener('keydown', hand, { signal })
  frame.update(tick, true)
  return () => {
    cancelFrame(tick)
    lenis.destroy()
    stop.abort()
  }
}
/**
 * Scrolling is a journey through generations. Lenis gives the wheel its weight,
 * and the camera follows the family line sideways as it climbs or goes down to the roots.
 */
export function useTravel(field: React.RefObject<HTMLDivElement | null>, points: Point[], height: number, go: Go) {
  const still = !!useReducedMotion()
  const road = useMemo(() => {
    const ys = points.map(({ y }) => y)
    return { spine: spineOf(points), top: Math.min(...ys) - 60, bottom: Math.max(...ys) + 60, height, still }
  }, [points, height, still])
  useLayoutEffect(() => {
    const el = field.current
    const content = el?.closest('.canvas')?.querySelector<HTMLElement>('.journey')
    if (el && content && height && wheeled()) return journey(el, content, road, go)
  }, [field, height, road, go])
}
