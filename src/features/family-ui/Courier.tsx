import { useLayoutEffect, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import { flightTime } from './camera'
import { Keeper } from './keeper'
import type { Point } from './layout'
import { drawn } from './stance'
import { Bird } from './Swallow'

/** Where the swallow of the first screen is right now, on its way out of the nest. */
function airborne(el: SVGGElement, bird: SVGGElement) {
  const map = (el.parentElement as SVGGElement | null)?.getScreenCTM()
  const seen = bird.getScreenCTM()
  if (!map || !seen) return
  const { x, y } = new DOMPoint(seen.e, seen.f).matrixTransform(map.inverse())
  const size = Math.hypot(seen.a, seen.b) / map.a / drawn
  return { x, y, size, tilt: (Math.atan2(seen.b, seen.a) * 180) / Math.PI }
}
/** One swallow for both screens: it leaves the first drawing in the same frame in which it enters this one. */
function takeOver(keeper: Keeper) {
  const wood = document.querySelector<SVGSVGElement>('.wood svg[data-flying="true"]')
  const bird = wood?.querySelector<SVGGElement>('[data-bird]')
  const from = bird && airborne(keeper.bird, bird)
  if (wood && from) wood.dataset.away = 'true'
  keeper.arrive(from ?? undefined)
  keeper.bird.style.visibility = ''
}
/** The map knows its place only after it has been measured. */
function whenPlaced(el: SVGGElement, then: () => void) {
  let frame = requestAnimationFrame(function wait() {
    if (el.parentElement?.hasAttribute('transform')) then()
    else frame = requestAnimationFrame(wait)
  })
  return () => {
    cancelAnimationFrame(frame)
  }
}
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
/** The swallow carries the gaze from the previous person to the chosen one, and lives there. */
export function Courier({ points, id }: Family) {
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
    const swallow = (keeper.current ??= new Keeper(bird.current, thread.current))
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
      takeOver(swallow)
    })
    return () => {
      cancel()
      sleep()
    }
  }, [id, still])
  useLayoutEffect(() => {
    seen.current = { points, id }
  }, [points, id])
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
