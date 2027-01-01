import { drawing } from './drawing'
import { within } from './handover'
import type { Seat, Stance } from './stance'

type Perch = Pick<Stance, 'x' | 'y' | 'size'>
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
  chasing = false
  private map: DOMMatrix | undefined
  constructor(private readonly bird: SVGGElement) {}
  /** How far the page has moved away under it since it was last drawn. */
  drift() {
    const now = (this.bird.parentElement as SVGGElement | null)?.getScreenCTM()
    return now && this.map ? { x: (this.map.e - now.e) / now.a, y: (this.map.f - now.f) / now.d } : { x: 0, y: 0 }
  }
  get aloft() {
    return !!this.room
  }
  /** Without a perch it only crosses from one page to another, or chases the camera over the words at the top of the tree. */
  rise(perch?: Perch, chasing = false) {
    this.chasing = chasing
    const room = document.querySelector<SVGGElement>('.sky [data-twin]')
    const [thread, bird] = [room?.querySelector<SVGPathElement>('path'), room?.querySelector<SVGGElement>('g')]
    if (!room || !thread || !bird) return
    this.room = room
    this.perch = perch
    this.render = drawing(bird, thread)
  }
  draw(now: Stance, seat: Seat) {
    const map = this.room && (this.bird.parentElement as SVGGElement | null)?.getScreenCTM()
    if (!this.room || !map) return
    this.map = map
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
