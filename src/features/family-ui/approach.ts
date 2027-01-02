import { zoomTransform } from 'd3'
import { useEffect } from 'react'
import { place, slim, type Go } from './camera'
import type { Point } from './layout'
import { dots } from './names'

/** Here a phone shows some three generations with their names. */
const near = 0.5
interface Sight {
  points: Point[]
  size: { w: number; h: number }
}
/** From afar a face is smaller than a finger, so a touch beside the faces brings the nearest of them closer. */
export function useApproach(field: React.RefObject<HTMLDivElement | null>, { points, size: { w, h } }: Sight, go: Go) {
  useEffect(() => {
    const stage = field.current?.parentElement
    if (!stage || !w || !slim(w)) return
    const come = ({ clientX, clientY, target }: MouseEvent) => {
      if (!field.current || (target instanceof Element && target.closest('[data-person]'))) return
      const camera = zoomTransform(field.current)
      if (camera.k >= dots) return
      const { left, top } = stage.getBoundingClientRect()
      const [x, y] = camera.invert([clientX - left - w / 2, clientY - top - h / 2])
      const away = (point: Point) => Math.hypot(point.x - x, point.y - y)
      const [first, ...rest] = points.filter((point) => point.near)
      if (!first) return
      const nearest = rest.reduce((a, b) => (away(b) < away(a) ? b : a), first)
      go(place({ k: near, x: nearest.x, y: nearest.y }), 700)
    }
    stage.addEventListener('click', come)
    return () => {
      stage.removeEventListener('click', come)
    }
  }, [field, points, w, h, go])
}
