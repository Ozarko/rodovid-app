import { useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import type { Point } from './layout'

/** When the cloth is woven anew, people who stay on it glide to their new places. */
export function useGlide(field: React.RefObject<HTMLDivElement | null>, points: Point[], id: string) {
  const previous = useRef(new Map<string, Point>())
  const still = useReducedMotion()
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = new Map(points.map((point) => [point.p.id, point]))
    const origin = before.get(id)
    if (still || !origin) return
    field.current?.querySelectorAll<HTMLElement>('[data-person]').forEach((button) => {
      const key = button.dataset.person ?? ''
      const old = before.get(key)
      const now = previous.current.get(key)
      if (!old || !now) return
      const dx = old.x - origin.x - now.x
      const dy = old.y - origin.y - now.y
      if (Math.abs(dx) + Math.abs(dy) < 1 || !button.parentElement) return
      button.parentElement.animate(
        [{ transform: `translate(${String(dx)}px, ${String(dy)}px)` }, { transform: 'none' }],
        {
          duration: 800,
          easing: 'cubic-bezier(0.65, 0, 0.35, 1)',
        },
      )
    })
  }, [field, points, id, still])
}
