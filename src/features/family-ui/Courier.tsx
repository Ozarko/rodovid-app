import { useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { Bird } from './Bird'
import { flightTime } from './pace'
import { entrust } from './carry'
import { takeOver, whenPlaced } from './handover'
import { Keeper } from './keeper'
import { radius, type Point } from './layout'
import { home, type Seat } from './stance'

interface Family {
  points: Point[]
  id: string
}
/** The camera is there first, and the swallow follows without haste. */
const unhurried = 1.75
/** How far everything moved on the drawing when the tree was measured anew from the chosen person. */
function shift(before: Family, now: Family) {
  const origin = before.points.find(({ p }) => p.id === now.id)
  if (origin) return { x: -origin.x, y: -origin.y }
  return now.points.find(({ p }) => p.id === before.id)
}
/** Brings the swallow to the chosen person and lets it live there. */
function useSwallow({ points, id }: Family, place: Seat) {
  const bird = useRef<SVGGElement>(null)
  const thread = useRef<SVGPathElement>(null)
  const keeper = useRef<Keeper>(undefined)
  const landed = useRef(false)
  const fresh = useRef<Family>({ points, id })
  const seen = useRef<Family>({ points, id })
  const still = useReducedMotion()
  // The same person with new points must not disturb the bird, so points are only remembered.
  useLayoutEffect(() => {
    fresh.current = { points, id }
  }, [points, id])
  useLayoutEffect(() => {
    if (!bird.current || !thread.current) return
    const swallow = (keeper.current ??= new Keeper(bird.current, thread.current, place))
    if (still) {
      landed.current = true
      swallow.bird.style.visibility = ''
      swallow.sit()
      return
    }
    const sleep = swallow.wake()
    if (landed.current) {
      const by = shift(seen.current, fresh.current)
      if (by && seen.current.id !== id) swallow.follow(by.x, by.y, flightTime(by.x, by.y) * unhurried)
      else swallow.settle()
      return sleep
    }
    swallow.bird.style.visibility = 'hidden'
    const cancel = whenPlaced(swallow.bird, () => {
      landed.current = true
      if (!entrust(swallow)) takeOver(swallow)
    })
    return () => {
      cancel()
      sleep()
    }
  }, [id, still, place])
  useLayoutEffect(() => {
    seen.current = { points, id }
  }, [points, id])
  useLayoutEffect(
    () => () => {
      keeper.current?.leave()
    },
    [],
  )
  return { bird, thread }
}
/** The swallow carries the gaze from the previous person to the chosen one, and lives there. */
export function Courier({ place = home, ...family }: Family & { place?: Seat }) {
  const { bird, thread } = useSwallow(family, place)
  return (
    <>
      <path ref={thread} aria-hidden className="courier" fill="none" stroke="#a44628" strokeWidth="1.2" strokeLinecap="round" opacity="0" />
      <g
        ref={bird}
        aria-hidden
        className="courier"
        fill="#242528"
        stroke="var(--paper)"
        strokeWidth="1.5"
        paintOrder="stroke"
        strokeLinejoin="round"
      >
        <Bird />
      </g>
    </>
  )
}
const nobody: Point[] = []
/** Beside the story it sits on the far side of the portrait, looks at the person and keeps clear of the name. */
const aside: Seat = { side: -1, angle: home.angle, scale: 0.6 }
export const Companion = ({ id }: { id: string }) => (
  <svg aria-hidden className="companion" viewBox={[-radius, -radius, 2 * radius, 2 * radius].join(' ')}>
    <g transform="scale(1)">
      <Courier points={nobody} id={id} place={aside} />
    </g>
  </svg>
)
