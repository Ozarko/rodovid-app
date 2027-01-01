import { drawing } from './drawing'
import { within } from './handover'
import { smooth, type Seat, type Stance } from './stance'
import type { Perch } from './swoop'

const mark = () => document.querySelector<SVGSVGElement>('.nest-mark')
/** The edge of the nest in the menu, in the measure of the drawing where the swallow lives. */
export function perchFor(bird: SVGGElement): Perch | undefined {
  const seen = mark()?.querySelector<SVGGElement>('[data-perch]')?.getScreenCTM()
  return seen ? within(bird, seen) : undefined
}
/** The menu lies over the page. On its way to the nest the swallow is drawn once more above both, in the same place. */
export class Twin {
  private room: SVGGElement | undefined
  private render: ReturnType<typeof drawing> | undefined
  private perch: Perch | undefined
  constructor(private readonly bird: SVGGElement) {}
  get aloft() {
    return !!this.room
  }
  rise(perch: Perch) {
    const room = document.querySelector<SVGGElement>('.aloft [data-twin]')
    const [thread, bird] = [room?.querySelector<SVGPathElement>('path'), room?.querySelector<SVGGElement>('g')]
    if (!room || !thread || !bird) return
    this.room = room
    this.perch = perch
    this.render = drawing(bird, thread)
  }
  draw(now: Stance, seat: Seat) {
    const map = this.room && (this.bird.parentElement as SVGGElement | null)?.getScreenCTM()
    if (!this.room || !map) return
    this.room.setAttribute('transform', `matrix(${[map.a, map.b, map.c, map.d, map.e, map.f].join(' ')})`)
    this.render?.(now, seat)
    this.room.style.display = 'inline'
    this.bird.style.opacity = '0'
    const near = this.perch && Math.hypot(now.x - this.perch.x, now.y - this.perch.y) < 200 * this.perch.size
    mark()?.setAttribute('data-fed', String(!!near))
  }
  land() {
    if (!this.room) return
    this.room.style.display = ''
    this.room = undefined
    this.bird.style.opacity = ''
    mark()?.removeAttribute('data-fed')
  }
}
const moving = 1250
/** The nest of the first screen flies up into the menu and stays there as the sign of the house. */
export function moveIn(sign: SVGSVGElement) {
  const wood = document.querySelector<SVGSVGElement>('.wood svg[data-flying="true"]')
  const from = wood?.querySelector<SVGGElement>('[data-home]')?.getScreenCTM()
  const room = document.querySelector<SVGGElement>('.aloft [data-moving]')
  const to = sign.querySelector<SVGGElement>('[data-home]')
  if (!wood || !from || !room || !to) return
  sign.style.visibility = 'hidden'
  const since = performance.now()
  const end = () => {
    cancelAnimationFrame(frame)
    room.style.display = ''
    sign.style.visibility = ''
  }
  const draw = () => {
    const goal = to.getScreenCTM()
    const t = smooth((performance.now() - since) / moving)
    if (!goal || t === 1) {
      end()
      return
    }
    wood.dataset.nested = 'true'
    // It shrinks evenly to the eye and rises a little earlier than it goes aside.
    const scale = from.a * (goal.a / from.a) ** t
    const x = from.e + (goal.e - from.e) * t ** 1.25
    const y = from.f + (goal.f - from.f) * t ** 0.8
    room.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(4)})`)
    room.style.display = 'inline'
    frame = requestAnimationFrame(draw)
  }
  let frame = 0
  draw()
  return end
}
