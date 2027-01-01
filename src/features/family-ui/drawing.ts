import { drawn, neck, strand, type Seat, type Stance } from './stance.ts'
import { spread } from './spread'

const n = (value: number) => value.toFixed(2)
/** Keeps a turning part from getting thinner than this. */
const least = (wide: number, thin: number) => (wide < 0 ? Math.min(wide, -thin) : Math.max(wide, thin))

/** Knows the parts of the drawing and gives them their places. */
export function drawing(bird: SVGGElement, thread: SVGPathElement) {
  const all = (name: string) => [...bird.querySelectorAll(`[data-${name}]`)]
  const [trunk, crown, bill] = [all('trunk'), all('crown'), all('beak')]
  const [[far], [wing], [tail], [eye]] = [all('far'), all('wing'), all('tail'), all('eye')]
  return (now: Stance, seat: Seat) => {
    const { x, y, size, turn, tilt, lift, nod, look, crane, flick, puff, shut } = now
    const scale = drawn * size
    // Seen from the front it is narrow, but never as thin as paper.
    const width = scale * least(turn, 0.2)
    bird.setAttribute(
      'transform',
      `translate(${n(x)} ${n(y)}) scale(${width.toFixed(4)} ${scale.toFixed(4)}) rotate(${n(tilt)})`,
    )
    spread(far ?? null, wing ?? null, lift)
    const full = `translate(0 8) scale(${(1 + 0.03 * puff).toFixed(3)} ${(1 + 0.12 * puff).toFixed(3)}) translate(0 -8)`
    for (const part of trunk) part.setAttribute('transform', full)
    const held = `translate(${n(neck[0] - crane)} ${n(neck[1])}) rotate(${n(nod)})`
    const seen = (wide: number) => `${held} scale(${wide.toFixed(3)} 1) translate(${n(-neck[0])} ${n(-neck[1])})`
    // The head is a ball: when it turns, only the beak and the throat grow narrow.
    for (const part of crown) part.setAttribute('transform', seen(least(look, 0.8)))
    for (const part of bill) part.setAttribute('transform', seen(look))
    tail?.setAttribute('transform', `rotate(${n(flick)} 10 1)`)
    eye?.setAttribute('transform', `${held} translate(${n(-5 * look)} -3) scale(1 ${n(1 - 0.85 * shut)}) translate(16 9)`)
    thread.setAttribute('opacity', n(now.thread))
    if (now.thread) thread.setAttribute('d', strand(now, seat))
  }
}
