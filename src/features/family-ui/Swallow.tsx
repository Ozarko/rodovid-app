import type { Ref } from 'react'
import { rising } from './takeoff'

const trunk = 'M-20 -4 Q-18 -9 -12 -10.6 Q-6.5 -11.5 -2.1 -8.4 Q5.2 -4.2 21 1 Q-12 19 -20 -4Z'
const crown = 'M-21 -9 Q-17 -19 -6 -11 L-4.6 -10 Q-4 -4 -10 -1 Q-17 0 -20 -4Z'
const beak = 'M-27 -6 L-21 -9 L-16 -8 L-16 -5 L-20 -4Z'
/** Body and head are outlined first and filled after, so the neck has no seam however the head turns. */
export function Bird() {
  return (
    <>
      <path data-far="" fill="#534440" d="M-6 0 Q-19 -24 8 -48 Q-1 -27 12 0Z" />
      <path data-tail="" d="M8 -3 Q27 0 52 -13 L24 3 L53 11 Q30 8 9 6Z" />
      <path data-trunk="" d={trunk} />
      <path data-crown="" d={crown} />
      <path data-beak="" d={beak} />
      <g stroke="none">
        <g data-trunk="">
          <path d={trunk} />
          <path fill="#f8f7f4" d="M-13 4 Q-9 -2 11 4 Q-4 12 -13 4" />
        </g>
        <path data-crown="" d={crown} />
        <g data-beak="">
          <path d={beak} />
          <path fill="#ca7445" d="M-20 -5 Q-15 -2 -10 -5 L-13 4 Q-18 1 -20 -5" />
        </g>
        <circle data-eye="" cx="-16" cy="-9" r="1.15" fill="#f8f7f4" />
      </g>
      <g data-wing="">
        <path d="M-8 -3 Q-4 -13 11 -9 L37 2 Q3 6 -8 -3Z" />
        <path fill="none" stroke="#d79868" strokeWidth="1" d="M-4 -5 Q5 -9 28 0 M1 -3 L17 0" />
      </g>
    </>
  )
}
export function Swallow({ ref }: { ref: Ref<SVGSVGElement> }) {
  return (
    <svg
      ref={ref}
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        opacity: 0,
      }}
    >
      <g data-scene="" strokeLinecap="round" strokeLinejoin="round">
        <ellipse rx="29" ry="6" cy="6" fill="#534440" stroke="#ca7445" strokeWidth="2" />
        <g data-bird="" fill="#242528" stroke="#f8f7f4" strokeWidth="1.5" paintOrder="stroke">
          <Bird />
        </g>
        <g fill="none" strokeWidth="2">
          <path fill="#f8f7f4" stroke="#534440" d="M-30 5 Q0 13 30 5 Q21 24 0 24 Q-20 23 -30 5Z" />
          <path stroke="#a44628" d="M-33 4 Q-4 24 29 8 M-28 10 Q3 32 26 11 M-21 15 Q-2 31 20 16" />
          <path stroke="#816456" d="M32 4 Q4 22 -28 8 M24 13 Q4 27 -24 12 M-7 11 l8 6 8 -6" />
          <path stroke="#ca7445" d="M-32 6 Q-4 15 33 5 M-17 19 Q0 14 17 20" />
        </g>
      </g>
    </svg>
  )
}

/** Raises both wings, from folded at 0 to high at 1. */
export function spread(far: Element | null, wing: Element | null, lift: number) {
  far?.setAttribute('transform', `scale(1 ${String(lift * 0.8)})`)
  wing?.setAttribute('transform', `rotate(${String(-66 * lift)}) scale(1 ${String(1 + 0.35 * Math.abs(lift))})`)
}
const clamp = (n: number) => Math.min(1, Math.max(0, n))
export function flight(svg: SVGSVGElement) {
  const bird = svg.querySelector('[data-bird]')
  const far = svg.querySelector('[data-far]')
  const wing = svg.querySelector('[data-wing]')
  if (!bird || !far || !wing) return () => undefined
  /** `away` counts the seconds since the swallow left. `shown` fades the nest together with the crown. */
  return (seconds: number, away?: number, shown = 1) => {
    const opacity = String(clamp((seconds - 2.05) * 3) * shown)
    if (svg.style.opacity !== opacity) svg.style.opacity = opacity
    if (away !== undefined) {
      const { x, y, tilt, lift } = rising(away)
      bird.setAttribute('opacity', '1')
      bird.setAttribute('transform', `translate(${String(x)} ${String(y)}) rotate(${String(tilt)}) scale(1.12)`)
      spread(far, wing, lift)
      return
    }
    const t = clamp((seconds - 3.3) / 2.4)
    const rest = Math.max(0, seconds - 5.7)
    const u = 1 - t
    const arc = Math.sin(Math.PI * t)
    const x = 540 * u * (1 - t * t)
    const y = -5 - 148 * u * u - 78 * arc * arc + 34 * Math.sin(2 * Math.PI * t) * arc
    const fold = clamp((seconds - 5.48) / 0.38)
    const beat = Math.sin(2 * Math.PI * (4 * t + 3 * t * t))
    const lift = (1 - fold) * (0.26 + 0.39 * arc ** 6 + beat * (0.68 - 0.42 * arc ** 6))
    const pitch = -12 * u + 16 * Math.sin(2 * Math.PI * t) + fold * (16 + 1.2 * Math.sin(rest * 2))
    const visibility = String(clamp(t * 12))
    if (bird.getAttribute('opacity') !== visibility) bird.setAttribute('opacity', visibility)
    bird.setAttribute(
      'transform',
      `translate(${String(x)} ${String(y + 0.48 * Math.sin(rest * 2))}) rotate(${String(pitch)}) scale(${String(1 + 0.12 * t)})`,
    )
    if (fold === 1 && wing.getAttribute('transform') === 'rotate(0)') return
    if (fold === 1) {
      wing.setAttribute('transform', 'rotate(0)')
      far.setAttribute('transform', 'scale(1 0)')
      return
    }
    spread(far, wing, lift)
  }
}
