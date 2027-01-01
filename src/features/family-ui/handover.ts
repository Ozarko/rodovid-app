import type { Keeper } from './keeper'
import { roost } from './roost'
import { drawn } from './stance'

/** Where a swallow is on the screen, in the measure of the drawing that `el` belongs to. */
export function within(el: SVGGElement, seen: DOMMatrix) {
  const map = (el.parentElement as SVGGElement | null)?.getScreenCTM()
  if (!map) return
  const { x, y } = new DOMPoint(seen.e, seen.f).matrixTransform(map.inverse())
  return { x, y, size: Math.hypot(seen.c, seen.d) / map.d / drawn }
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
  let last = roost.claim()
  const first = last ? undefined : nest(bird)
  if (!last && !first) {
    // Nobody has seen it yet, so it comes from its family in the menu.
    roost.settle()
    last = roost.claim()
  }
  const over = last && within(bird, last.seen)
  // It is in sight all the way, so it must not come up like something new.
  bird.style.animation = 'none'
  if (last && over) {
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
