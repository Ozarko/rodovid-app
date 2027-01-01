import { dark, type Flow } from './flow'
import type { Sight } from './gaze'
import { world } from './yarn'
import type { Network } from './layout'

/** Seconds the light needs for one generation. */
const pace = 0.55
const tail = 0.7
/**
 * The family line of one person: every bough from their eldest elders down to them, and on to the youngest.
 * Each bough gets the stretch of the way the light covers on it.
 */
export function lineage({ links }: Pick<Network, 'links'>, id: string) {
  const way = new Map<string, readonly [number, number]>()
  const climb = (up: boolean) => {
    const line = new Set([id])
    for (const next of line)
      for (const { source, target, partner } of links) {
        const [here, there] = up ? [source, target] : [target, source]
        if (partner || here.p.id !== next) continue
        line.add(there.p.id)
        way.set(`${source.p.id}<${target.p.id}`, [source.generation - 1, source.generation])
      }
  }
  climb(true)
  climb(false)
  return way
}
/** A light runs along a family line once, from the roots to the crown. */
export class Beam {
  network: Network | undefined
  begin = Infinity
  first = 0
  last = 0
  readonly flow: Flow
  readonly still: () => boolean
  constructor(flow: Flow, still: () => boolean) {
    this.flow = flow
    this.still = still
  }
  send(id: string, begin: number) {
    if (!this.network || this.still()) return
    const way = lineage(this.network, id)
    const ends = [...way.values()].flat()
    this.first = Math.min(...ends)
    this.last = Math.max(...ends) + tail
    this.begin = ends.length ? begin : Infinity
    this.flow.light(way)
  }
  /** Someone new is chosen: their line lights up as soon as the branches have settled. */
  follow(network: Network | undefined, begin: number) {
    const changed = network !== this.network
    this.network = network
    const id = network?.points[0]?.p.id
    if (changed && id) this.send(id, begin)
  }
  draw(now: number) {
    const seconds = (now - this.begin) / 1000
    const spot = this.first + seconds / pace
    this.flow.uniforms.pulse.value = seconds >= 0 && spot < this.last ? spot : dark
  }
}

/** How long the light climbs one thread, in seconds. Uneven, so there is no common rhythm. */
const breath = [3.4, 4.6, 3.9, 5.1]
interface Ember {
  key: string
  begin: number
  span: number
}
/** A few threads glow at a time, each for itself: a soft light rises from the elders towards the young. */
export class Embers {
  readonly slots: Ember[] = breath.map((span, i) => ({ key: '', begin: (i * span) / 4 - span, span }))
  pairs: Flow['pairs'] = []
  places = new Map<string, number>()
  readonly flow: Flow
  constructor(flow: Flow) {
    this.flow = flow
  }
  /** Boughs that can be seen. Twigs and windings are too small to carry a light. */
  pick({ left, top, scale, w, h }: Sight) {
    const seen = this.pairs.filter(({ to }) => {
      const [x, y] = to.points[to.points.length >> 1] ?? [NaN, NaN]
      const inside = x > left && x < left + w / scale && y > top && y < top + h / scale
      return to.space === world && to.key.includes('|') && inside
    })
    return seen[Math.floor(Math.random() * seen.length)]?.to.key ?? ''
  }
  draw(seconds: number, sight: Sight) {
    if (this.pairs !== this.flow.pairs) {
      this.pairs = this.flow.pairs
      this.places = new Map(
        this.pairs.map(({ to, order }, i) => [to.key, order ?? i / Math.max(1, this.pairs.length - 1)]),
      )
    }
    this.slots.forEach((slot, i) => {
      if (seconds > slot.begin + slot.span) {
        slot.begin = seconds + Math.random() * 0.9
        slot.key = this.pick(sight)
      }
      const t = Math.min(1, Math.max(0, (seconds - slot.begin) / slot.span))
      const place = this.places.get(slot.key)
      // The light starts below the thread and leaves above it, so it never appears at once.
      this.flow.uniforms.embers.value[i]?.set(
        place ?? -1,
        t * 1.4 - 0.2,
        place === undefined ? 0 : Math.sin(Math.PI * t),
      )
    })
    this.flow.uniforms.apart.value = 0.5 / Math.max(1, this.pairs.length - 1)
  }
}
