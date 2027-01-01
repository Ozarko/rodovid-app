import { useMemo } from 'react'
import { likely } from './certainty'
import { radius, type Point } from './layout'

/** From afar one word stands over the groups beside the tree. Nearer, everybody there has it under the name. */
export function Beside({ points }: { points: Point[] }) {
  const place = useMemo(() => {
    const loose = points.filter(({ p }) => p.tie === 'loose')
    if (!loose.length || loose.length === points.length) return
    return { left: Math.max(...loose.map(({ x }) => x)) + radius, top: Math.min(...loose.map(({ y }) => y)) - radius }
  }, [points])
  return (
    place && (
      <p className="beside" style={place} aria-hidden>
        {likely}
      </p>
    )
  )
}
