import type { Ref } from 'react'
import { Bird } from './Bird'
import { carry } from './carry'
import { edge, Nest } from './Nest'
import { spread } from './spread'
import { rising } from './takeoff'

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
        <Nest>
          <g data-bird="" fill="#242528" stroke="#f8f7f4" strokeWidth="1.5" paintOrder="stroke">
            <Bird />
          </g>
        </Nest>
      </g>
    </svg>
  )
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))
export function flight(svg: SVGSVGElement) {
  const bird = svg.querySelector('[data-bird]')
  const far = bird?.querySelector('[data-far]')
  const wing = bird?.querySelector('[data-wing]')
  if (!bird || !far || !wing) return () => undefined
  /** `away` counts the seconds since the swallow left. `shown` fades the nest together with the crown. */
  return (seconds: number, away?: number, shown = 1) => {
    const opacity = String(clamp((seconds - 2.05) * 3) * shown)
    if (svg.style.opacity !== opacity) svg.style.opacity = opacity
    if (away !== undefined) {
      const { x, y, tilt, lift } = rising(away)
      bird.setAttribute('opacity', '1')
      bird.setAttribute('transform', `translate(${String(x + edge.x)} ${String(y + edge.y + 5)}) rotate(${String(tilt)}) scale(${String(edge.size + 0.42 * clamp(away))})`)
      spread(far, wing, lift)
      carry(svg, away)
      return
    }
    const t = clamp((seconds - 3.3) / 2.4)
    const rest = Math.max(0, seconds - 5.7)
    const fed = String(t > 0.5 && rest < 3)
    if (svg.dataset.fed !== fed) svg.dataset.fed = fed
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
      `translate(${String(x + edge.x)} ${String(y + edge.y + 5 + 0.48 * Math.sin(rest * 2))}) rotate(${String(pitch)}) scale(${String(1 - (1 - edge.size) * t)})`,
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
