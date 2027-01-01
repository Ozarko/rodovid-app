import { timer, type Timer } from 'd3'
import { drawing } from './drawing'
import { cares, other, stay, type Errand } from './errands.ts'
import { asleep, pause } from './perching.ts'
import { clamp, drawn, home, rest, type Stance } from './stance.ts'
import { crossing } from './swoop.ts'

/** Where on the screen the swallow is, and how it holds itself. */
export interface Sighting {
  seen: DOMMatrix
  pose: Stance
}
interface Way {
  time: number
  at: (ms: number) => Stance
}
const frame = 40
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const crown = () => document.querySelector<SVGSVGElement>('.wood[data-cover="true"] svg')
const sign = () => document.querySelector<SVGSVGElement>('.nest-mark')
/** The edge of the nest on the screen: in the menu, and on the first screen in the crown. */
function perch(): Stance | undefined {
  const edge = sign()?.querySelector<SVGGElement>('[data-perch]') ?? crown()?.querySelector<SVGGElement>('[data-bird]')
  const map = edge?.getScreenCTM()
  return map ? { ...rest(home), x: map.e, y: map.f, size: Math.hypot(map.c, map.d) / drawn } : undefined
}
/** There is one swallow on the whole site. While nobody has it, it is at home in the nest or on its way there, always in sight. */
class Roost {
  /** Somebody's portrait has it now. */
  private held = false
  private now: Stance | undefined
  private clock: Timer | undefined
  private later = 0
  private last: Errand | undefined
  /** It is let go where it was seen, and flies home from there. */
  take({ seen, pose }: Sighting) {
    this.held = false
    this.now = {
      ...{ ...pose, thread: 0, pull: 0, slack: 0 },
      x: clamp(seen.e, 0, innerWidth),
      y: clamp(seen.f, 0, innerHeight),
      size: Math.hypot(seen.c, seen.d) / drawn,
    }
    crown()?.setAttribute('data-guest', '')
    window.addEventListener('resize', this.perched)
    this.put(this.now)
    if (calm()) this.perched()
    else this.fly()
  }
  /** It is on its way with the nest, and whoever leads it shows here where it is. */
  lead(now: Stance) {
    this.held = false
    this.put(now)
  }
  /** Whoever takes it gets it in the very place where it is seen. */
  claim(): Sighting | undefined {
    this.held = true
    const { now } = this
    const seen = now && this.room()?.bird.getScreenCTM()
    this.rest()
    return now && seen ? { seen, pose: now } : undefined
  }
  /** A page where nobody has called it yet. It is seen in the nest first, and only then goes anywhere. */
  begin() {
    if (this.held || this.now) return
    const wood = document.querySelector<SVGSVGElement>('.wood svg[data-flying="true"]')
    const seen = wood?.querySelector<SVGGElement>('[data-bird]')?.getScreenCTM()
    if (wood && seen) {
      wood.dataset.away = 'true'
      this.take({ seen, pose: { ...rest(home), lift: 0.6 } })
      return
    }
    this.settle()
    if (!calm()) this.room()?.room.animate([{ opacity: 0 }, { opacity: 1 }], 320)
    this.live()
  }
  settle() {
    window.addEventListener('resize', this.perched)
    this.perched()
  }
  private room() {
    const room = document.querySelector<SVGGElement>('.sky [data-twin]')
    const [thread, bird] = [room?.querySelector<SVGPathElement>('path'), room?.querySelector<SVGGElement>('g')]
    return room && thread && bird ? { room, thread, bird } : undefined
  }
  private put(now: Stance) {
    const place = this.room()
    if (!place) return
    this.now = now
    place.room.removeAttribute('transform')
    place.room.style.display = 'inline'
    drawing(place.bird, place.thread)(now, home)
  }
  private readonly perched = () => {
    const edge = perch()
    if (edge && !this.clock) this.put(edge)
  }
  private run({ time, at }: Way, done: () => void) {
    this.clock?.stop()
    let [gone, before] = [0, performance.now()]
    this.clock = timer(() => {
      const now = performance.now()
      gone = Math.min(time, gone + Math.min(frame, now - before))
      before = now
      this.put(at(gone))
      if (gone < time) return
      this.clock?.stop()
      this.clock = undefined
      done()
    })
  }
  private fly() {
    const [from, end] = [this.now, perch()]
    if (!from) return
    if (!end) {
      // No page is here yet. It beats its wings where it is, and looks for the nest again.
      this.run({ time: 120, at: (ms) => ({ ...from, lift: 0.3 + 0.5 * Math.cos((ms / 120) * 2 * Math.PI) }) }, () => {
        this.fly()
      })
      return
    }
    const way = crossing(from, end, { ceiling: 26 })
    // The crown may still be moving while it is on its way.
    const at = (ms: number) => {
      const [now, goal, part] = [way.at(ms), perch() ?? end, ms / way.time]
      if (part > 0.7) sign()?.setAttribute('data-fed', 'true')
      const size = now.size + (goal.size - end.size) * part
      return { ...now, x: now.x + (goal.x - end.x) * part, y: now.y + (goal.y - end.y) * part, size }
    }
    this.run({ time: way.time, at }, () => {
      this.arrive()
    })
  }
  private arrive() {
    const tree = crown()
    if (!tree) {
      this.live()
      return
    }
    // The crown has a swallow of its own, which takes this place in the same frame.
    if (Number(tree.style.opacity) > 0.95) this.rest()
    else {
      this.perched()
      this.later = window.setTimeout(() => {
        this.arrive()
      }, 60)
    }
  }
  private live() {
    sign()?.removeAttribute('data-fed')
    if (calm()) return
    this.later = window.setTimeout(() => {
      const there = perch()
      const errand = other(Object.keys(cares) as (keyof typeof cares)[], this.last as keyof typeof cares, Math.random)
      if (!there || !errand || document.hidden || asleep(new Date().getHours())) {
        this.live()
        return
      }
      this.last = errand
      sign()?.setAttribute('data-fed', 'true')
      this.run(stay(there, cares[errand]), () => {
        this.live()
      })
    }, pause(false, Math.random))
  }
  /** It is somebody else's now, and is not drawn here any more. */
  private rest() {
    window.clearTimeout(this.later)
    window.removeEventListener('resize', this.perched)
    this.clock?.stop()
    this.clock = undefined
    this.now = undefined
    const place = this.room()
    if (place) place.room.style.display = ''
    crown()?.removeAttribute('data-guest')
    sign()?.removeAttribute('data-fed')
  }
}
export const roost = new Roost()
