import type { ZoomTransform } from 'd3'
import { startTransition, useLayoutEffect, useMemo, useState } from 'react'
import { many, radius, type Point } from './layout'

/** From farther away than this a face is a dot, and the rings of the threads show everybody. */
const distant = (w: number) => (w < 700 ? 0.15 : 0.25)
/** People a little beyond the screen are ready before the camera comes to them. */
const margin = 320
interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
/** The part of the tree on the screen, in large steps, so that a moving camera seldom changes it. */
function boxOf({ x, y, k }: ZoomTransform, { clientWidth: w, clientHeight: h }: Element): Box | undefined {
  if (k < distant(w)) return undefined
  const step = margin / k
  const low = (n: number) => Math.floor((n - margin) / k / step) * step
  const high = (n: number) => Math.ceil((n + margin) / k / step) * step
  return { left: low(-w / 2 - x), right: high(w / 2 - x), top: low(-h / 2 - y), bottom: high(h / 2 - y) }
}
const same = (a: Box | undefined, b: Box | undefined) => a === b || (!!a && !!b && String(Object.values(a)) === String(Object.values(b)))

/** Who is drawn with a face. In a small family that is everybody. */
export function useSight(field: React.RefObject<HTMLElement | null>, points: Point[], here: Point[]) {
  const [box, look] = useState<Box>()
  const crowd = points.length > many
  useLayoutEffect(() => {
    const el = field.current
    const stage = el?.parentElement
    if (!el || !stage || !crowd) return
    const follow = (event: Event) => {
      const next = boxOf((event as CustomEvent<ZoomTransform>).detail, stage)
      startTransition(() => {
        look((now) => (same(now, next) ? now : next))
      })
    }
    el.addEventListener('lens', follow)
    return () => {
      el.removeEventListener('lens', follow)
    }
  }, [field, crowd])
  return useMemo(() => {
    if (!crowd) return here
    return here.filter(({ near, x, y }) => {
      if (near) return true
      return !!box && x > box.left - radius && x < box.right + radius && y > box.top - radius && y < box.bottom + radius
    })
  }, [crowd, here, box])
}
