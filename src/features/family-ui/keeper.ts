import { timer, type Timer } from 'd3'
import { acts, asleep, choose, dozing, isGreat, pause, perform, range, respite, walk } from './perching.ts'
import type { Idea, Motion } from './perching.ts'
import { clamp, home, mix, rest, smooth, type Seat, type Stance } from './stance.ts'
import { drawing } from './drawing'
import { Twin, perchFor } from './nesting'
import { arrival, joining, passage, swoop, visit } from './swoop.ts'

const near = 105
/** A busy page may hold a frame back. The bird then flies on from where it was seen, it never skips ahead. */
const frame = 40
type Phase = 'away' | 'rest' | 'act' | 'gaze'

/** Leads the swallow: brings it to the chosen person and lets it live there until the next choice. */
export class Keeper {
  now: Stance
  private seat: Seat
  private phase: Phase = 'away'
  private drowsy = false
  private last: Idea | undefined
  private timer = 0
  private clock: Timer | undefined
  private flown = 0
  private moved = 0
  private heard = 0
  private stared = 0
  private view: string | null | undefined
  private readonly draw: ReturnType<typeof drawing>
  /** Above the menu it is seen as its own likeness. */
  readonly twin: Twin
  constructor(
    readonly bird: SVGGElement,
    thread: SVGPathElement,
    /** Where it sits down when it comes. */
    private readonly place: Seat = home,
  ) {
    this.seat = place
    this.now = rest(place)
    this.draw = drawing(bird, thread)
    this.twin = new Twin(bird)
  }
  /** Listens to the page. The answer stops everything, wherever the swallow is. */
  wake() {
    const field = this.bird.closest('.field')
    field?.addEventListener('lens', this.disturb)
    document.addEventListener('visibilitychange', this.watch)
    window.addEventListener('pointermove', this.notice, { passive: true })
    window.addEventListener('scroll', this.scrolled, { passive: true })
    return () => {
      this.halt()
      this.phase = 'away'
      field?.removeEventListener('lens', this.disturb)
      document.removeEventListener('visibilitychange', this.watch)
      window.removeEventListener('pointermove', this.notice)
      window.removeEventListener('scroll', this.scrolled)
    }
  }
  sit() {
    this.halt()
    this.twin.land()
    this.seat = this.place
    this.put(rest(this.place))
  }
  arrive(from?: Pick<Stance, 'x' | 'y' | 'size' | 'tilt'>) {
    const { place } = this
    // Only in the tree does it come straight from the nest. Beside a story it flies in from its own side.
    const nested = place === home ? from : undefined
    const air = { ...rest(place), lift: 0.8, ...(nested ?? { x: 620 * place.side, y: -420 }) }
    this.travel(nested ? arrival(air) : passage(air, place, 2600), air)
  }
  /** It sat with the same person on the last page and flies over to where their portrait is now. */
  come(from: Stance) {
    const calm = rest(this.place)
    const far = Math.hypot(calm.x - from.x, calm.y - from.y)
    this.travel(far > 14 ? joining(from, this.place) : { time: 280, seat: this.place, at: () => calm }, { ...from, thread: 0 })
  }
  /** Someone else is chosen: the tree is measured from them now, and the bird flies on from where it is. */
  follow(dx: number, dy: number, time: number) {
    const from = { ...this.now, x: this.now.x + dx, y: this.now.y + dy, thread: 0 }
    this.travel(passage(from, this.nearest(from), time), from)
  }
  /** Leaves everything and sits down quietly on the nearer side. */
  settle() {
    const seat = this.nearest(this.now)
    const calm = rest(seat)
    const far = Math.hypot(calm.x - this.now.x, calm.y - this.now.y)
    this.travel(far > 14 ? passage(this.now, seat) : { time: 280, seat, at: () => calm })
  }
  private nearest({ x, y, turn }: Stance): Seat {
    const side = Math.abs(x) > 20 ? Math.sign(x) : Math.sign(turn)
    const here = rest(this.seat)
    if (Math.hypot(here.x - x, here.y - y) < 14) return this.seat
    return { ...this.place, side: side < 0 ? -1 : 1 }
  }
  private travel(motion: Motion, from = this.now) {
    this.put(from)
    this.run(motion, 'away')
  }
  private put(now: Stance) {
    this.now = now
    this.draw(now, this.seat)
    this.twin.draw(now, this.seat)
  }
  private halt() {
    window.clearTimeout(this.timer)
    this.clock?.stop()
  }
  /** The first moments lead over from the present pose, so nothing ever snaps. */
  private run(motion: Motion, phase: Phase, done = this.wait) {
    this.halt()
    this.drowsy = false
    this.phase = phase
    const { time, seat, flying, at } = motion
    const from = this.now
    if (flying || phase === 'away') this.seat = seat
    let [gone, before] = [0, performance.now()]
    this.clock = timer(() => {
      const now = performance.now()
      gone = Math.min(time, gone + Math.min(frame, now - before))
      before = now
      const next = at(gone)
      const eased = mix(from, next, smooth(gone / Math.min(220, time)))
      this.put(flying ? { ...eased, x: next.x, y: next.y, size: next.size } : eased)
      if (gone < time) return
      this.clock?.stop()
      this.seat = seat
      done()
    })
  }
  private later(what: () => void, ms: number) {
    window.clearTimeout(this.timer)
    if (!document.hidden) this.timer = window.setTimeout(what, ms)
  }
  private readonly wait = () => {
    this.phase = 'rest'
    this.twin.land()
    this.later(this.next, pause(false, Math.random))
  }
  private seen() {
    const { left, right, top, bottom } = this.bird.getBoundingClientRect()
    return right > 0 && bottom > 0 && left < innerWidth && top < innerHeight
  }
  private readonly next = () => {
    const night = asleep(new Date().getHours())
    if (!this.seen() || performance.now() - this.moved < 1200) this.wait()
    else if (night && !this.drowsy) this.doze()
    else {
      const rested = performance.now() - this.flown > respite
      this.act(choose({ last: this.last, night, rested, nest: !!perchFor(this.bird) }, Math.random))
    }
  }
  private act(idea: Idea) {
    this.last = idea
    if (isGreat(idea)) this.flown = performance.now()
    this.run(this.motion(idea), 'act')
  }
  private motion(idea: Idea): Motion {
    if (idea === 'cross' || idea === 'under' || idea === 'loop') return swoop(idea, this.seat)
    if (idea === 'visit') {
      const perch = perchFor(this.bird)
      if (!perch) return perform(acts.glance, this.seat)
      this.twin.rise(perch)
      return visit(this.seat, perch)
    }
    if (idea !== 'walk') return perform(acts[idea], this.seat, 0.92 + Math.random() * 0.22)
    const [low, high] = range
    const up = this.seat.angle < (low + high) / 2
    return walk(this.seat, up ? high - Math.random() * 0.08 : low + Math.random() * 0.08)
  }
  private doze() {
    const { seat } = this
    this.run({ time: 1800, seat, at: (ms) => mix(rest(seat), dozing(seat, 0), smooth(ms / 1800)) }, 'act', () => {
      this.phase = 'rest'
      this.drowsy = true
      this.breathe(performance.now(), performance.now() + pause(true, Math.random))
    })
  }
  /** Ten small changes a second are enough for a breath. */
  private breathe(since: number, until: number) {
    const now = performance.now()
    if (now > until) {
      this.next()
      return
    }
    const seen = this.seen()
    if (seen) this.put(dozing(this.seat, now - since))
    this.later(
      () => {
        this.breathe(since, until)
      },
      seen ? 100 : 2000,
    )
  }
  /** The tree is dragged or zoomed: whatever it was doing, it sits down at once. */
  private readonly disturb = () => {
    // Refreshed data puts the camera where it already is. That is no reason to stop.
    const view = this.bird.parentElement?.getAttribute('transform')
    if (view === this.view) return
    this.view = view
    this.moved = performance.now()
    if (this.phase === 'act' || this.phase === 'gaze') this.settle()
  }
  /** The menu stays where it is while the page moves, so the way to the nest is no longer true. */
  private readonly scrolled = () => {
    if (this.twin.aloft && this.phase === 'act') this.settle()
  }
  private readonly watch = () => {
    if (this.phase === 'away') return
    if (document.hidden) {
      this.halt()
      this.twin.land()
      this.put(rest(this.seat))
      this.phase = 'rest'
      this.drowsy = false
    } else this.wait()
  }
  private busy(now: number) {
    const free = this.phase === 'rest' || this.phase === 'gaze'
    return !free || now - this.heard < 120 || now - this.moved < 600
  }
  /** It looks at a pointer that comes near, for a few seconds. Then it knows it. */
  private readonly notice = (event: PointerEvent) => {
    const now = event.timeStamp
    if (event.pointerType === 'touch' || this.busy(now)) return
    this.heard = now
    const map = (this.bird.parentElement as SVGGElement | null)?.getScreenCTM()
    if (!map) return
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(map.inverse())
    const calm = rest(this.seat)
    const [dx, dy] = [x - calm.x, y - calm.y + 5]
    if (Math.hypot(dx, dy) > near) {
      this.stared = 0
      if (this.phase === 'gaze') this.settle()
      return
    }
    this.stared ||= now
    if (now - this.stared < 5000) this.gaze(dx, dy)
  }
  private gaze(dx: number, dy: number) {
    const { seat } = this
    const behind = dx * seat.side > 4
    const up = clamp((Math.atan2(-dy, Math.abs(dx) + 12) * 180) / Math.PI, -42, 24)
    const target = { ...rest(seat), look: behind ? -0.9 : 1, nod: behind ? -up - 16 : up, tilt: up * 0.12 }
    const same = Math.abs(this.now.nod - target.nod) < 4 && this.now.look * target.look > 0
    if (this.phase === 'gaze' && same) return
    this.run({ time: 260, seat, at: () => target }, 'gaze', () => {
      this.later(() => {
        this.settle()
      }, 1900)
    })
  }
}
