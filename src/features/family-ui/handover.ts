import type { Keeper } from './keeper'
import { drawn, type Stance } from './stance'

/** Where a swallow is on the screen, in the measure of the drawing that `el` belongs to. */
export function within(el: SVGGElement, seen: DOMMatrix) {
  const map = (el.parentElement as SVGGElement | null)?.getScreenCTM()
  if (!map) return
  const { x, y } = new DOMPoint(seen.e, seen.f).matrixTransform(map.inverse())
  return { x, y, size: Math.hypot(seen.a, seen.b) / map.a / drawn }
}
/** How the swallow of the last page was seen when that page closed. */
let left: { seen: DOMMatrix; pose: Stance; at: number } | undefined
export function remember(keeper: Keeper) {
  const seen = keeper.bird.getScreenCTM()
  keeper.twin.land()
  left = seen && keeper.bird.style.visibility !== 'hidden' ? { seen, pose: keeper.now, at: performance.now() } : undefined
}
/** The nest of the first screen, while its swallow is in the air. */
function nest(bird: SVGGElement) {
  const wood = document.querySelector<SVGSVGElement>('.wood svg[data-flying="true"]')
  const seen = wood?.querySelector<SVGGElement>('[data-bird]')?.getScreenCTM()
  const out = seen && within(bird, seen)
  return wood && out && { wood, from: { ...out, tilt: (Math.atan2(seen.b, seen.a) * 180) / Math.PI } }
}
/** There is one swallow for all pages: it leaves one drawing in the same frame in which it enters the next. */
export function takeOver(keeper: Keeper) {
  const { bird } = keeper
  const last = left && performance.now() - left.at < 1500 ? left : undefined
  left = undefined
  const over = last && within(bird, last.seen)
  const first = over ? undefined : nest(bird)
  if (over) {
    // It is in sight all the way, so it must not come up like something new.
    bird.style.animation = 'none'
    document.querySelector<SVGSVGElement>('.wood svg')?.setAttribute('data-away', 'true')
    keeper.come({ ...last.pose, ...over })
  } else {
    if (first) first.wood.dataset.away = 'true'
    keeper.arrive(first?.from)
  }
  bird.style.visibility = ''
}
/** A drawing knows its place only after it has been measured. */
export function whenPlaced(el: SVGGElement, then: () => void) {
  let frame = requestAnimationFrame(function wait() {
    if (el.parentElement?.hasAttribute('transform')) then()
    else frame = requestAnimationFrame(wait)
  })
  return () => {
    cancelAnimationFrame(frame)
  }
}
