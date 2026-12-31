import { startTransition, useEffect, useMemo, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import type { Point } from './layout'

/** The closest kin come first. The others join while the swallow is landing, so the flight is never held up. */
export function useArrival(points: Point[], grows: boolean) {
  const [reach, widen] = useState(1)
  const still = useReducedMotion()
  const furthest = Math.max(...points.map(({ generation }) => Math.abs(generation)))
  useEffect(() => {
    if (reach >= furthest) return
    const next = setTimeout(
      () => {
        startTransition(() => {
          widen(reach + 1)
        })
      },
      still ? 0 : reach === 1 ? (grows ? 2400 : 900) : 60,
    )
    return () => {
      clearTimeout(next)
    }
  }, [reach, furthest, grows, still])
  const here = useMemo(() => points.filter(({ generation }) => Math.abs(generation) <= reach), [points, reach])
  /** Milliseconds until a face surfaces: first the threads arrive, then the people. */
  const wait = (generation: number) => {
    if (reach > 1) return 150
    return grows ? 1700 + Math.abs(generation) * 140 : 300 + Math.abs(generation) * 60
  }
  return { here, wait }
}
/** A choice may move a person to another place in the list, and that must not play the entrance again. */
export function surfaced({ currentTarget, animationName }: React.AnimationEvent<HTMLElement>) {
  if (animationName === 'sew') return
  currentTarget.style.animation = 'none'
  delete currentTarget.dataset.opens
}
