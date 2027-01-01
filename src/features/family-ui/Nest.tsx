import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { moveIn } from './nesting'
import { Bird } from './Bird'

const young = [
  { x: -9, y: -4, size: 0.34, tilt: -6, side: 1 },
  { x: 11, y: -4, size: 0.34, tilt: 10, side: -1 },
  { x: 1, y: -7, size: 0.38, tilt: 2, side: 1 },
]
/** A nestling with its beak wide open. */
function Chick({ x, y, size, tilt, side }: (typeof young)[number]) {
  return (
    <g transform={`translate(${String(x)} ${String(y)}) rotate(${String(tilt)}) scale(${String(size * side)} ${String(size)})`}>
      <g data-chick="" fill="#38353a" stroke="#f8f7f4" strokeWidth="1.7" paintOrder="stroke">
        <path d="M-10 34C-13 20-12 12-9.6 7-12.4 2-11-6-5-9.4 2-13 11-8.6 11.4 0 11.6 4 10.6 6 10 8 13 14 13 24 12 34Z" />
        <path fill="#e0a05e" d="M-6-7.4C-9-11.6-12-14.4-16-16-15.6-10-14-6-11.6-3.4-14.6-3-17-2-19-.2-14 2.8-9.6 2.8-6.6.8Z" />
        <g stroke="none">
          <path fill="#a44628" d="M-6.6-5.4C-9-9-11-11.4-13.8-13-13.2-8.6-12-5.4-10-3.3-12-2.8-13.6-2.2-15.2-1-12 .6-9 .6-7-.6Z" />
          <path fill="#ca7445" d="M-9.6 2C-4 4.4 0 3.6 3 1.4 3.6 7 .6 10.4-4 10.6-7 10-9.4 7-9.6 2Z" />
          <path fill="#f8f7f4" d="M-9 15C-4 18 1 17 4 14 6 20 5 27 4 34H-7C-10 26-10 20-9 15Z" />
          <circle cx="-1.6" cy="-3.8" r="2" fill="#f8f7f4" />
        </g>
      </g>
    </g>
  )
}
/** The nest with the mother and three young. Whoever comes to them stands behind its front edge. */
export function Nest({ children }: { children?: ReactNode }) {
  return (
    <g data-home="" strokeLinecap="round" strokeLinejoin="round">
      <ellipse rx="39" ry="7" cy="7" fill="#534440" stroke="#ca7445" strokeWidth="2.4" />
      <g transform="translate(-31 -7) scale(-.66 .66) rotate(6)" fill="#242528" stroke="#f8f7f4" strokeWidth="2" paintOrder="stroke">
        <Bird folded />
      </g>
      {young.map((one) => (
        <Chick key={one.x} {...one} />
      ))}
      {children}
      <g fill="none" strokeWidth="2.5" transform="scale(1.32)">
        <path fill="#816456" stroke="#534440" d="M-30 5 Q0 13 30 5 Q21 24 0 24 Q-20 23 -30 5Z" />
        <path stroke="#a44628" d="M-33 4 Q-4 24 29 8 M-28 10 Q3 32 26 11 M-21 15 Q-2 31 20 16" />
        <path stroke="#816456" d="M32 4 Q4 22 -28 8 M24 13 Q4 27 -24 12 M-7 11 l8 6 8 -6" />
        <path stroke="#ca7445" d="M-32 6 Q-4 15 33 5 M-17 19 Q0 14 17 20" />
      </g>
    </g>
  )
}
/** Where the father sits down: on the right edge, facing the young. */
export const edge = { x: 34, y: -8, size: 0.7 }
/** The sign of the house in the menu. */
export function NestMark() {
  const sign = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => (sign.current ? moveIn(sign.current) : undefined), [])
  return (
    <svg ref={sign} aria-hidden className="nest-mark" viewBox="-68 -23 114 57">
      <Nest />
      <g data-perch="" transform={`translate(${String(edge.x)} ${String(edge.y)}) scale(${String(edge.size)})`} />
    </svg>
  )
}
/** What flies over the menu: the nest on its way in, and the swallow on its visits. */
export function Aloft() {
  return (
    <svg aria-hidden className="aloft">
      <g data-moving="">
        <Nest />
      </g>
      <g data-twin="">
        <path fill="none" stroke="#a44628" strokeWidth="1.2" strokeLinecap="round" opacity="0" />
        <g fill="#242528" stroke="var(--paper)" strokeWidth="1.5" paintOrder="stroke" strokeLinejoin="round">
          <Bird />
        </g>
      </g>
    </svg>
  )
}
