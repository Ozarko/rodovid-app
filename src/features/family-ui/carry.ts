import { within } from './handover'
import type { Keeper } from './keeper'
import { edge } from './Nest'
import { ahead, climbing, homeward, reel, voyage, widths, type Box, type Goal, type Spot, type Start, type Voyage } from './reel.ts'
import { roost } from './roost'
import type { Stance } from './stance'
import { ribbon, type Place } from './wattle'

/** A busy page may hold a frame back. The swallow then flies on from where it was seen, it never skips ahead. */
const frame = 40
/** The swallow rises out from behind the edge of the nest. From here on it is drawn above the page. */
const clear = 280
/** While the page with the menu is not there yet, time runs slowly, and the swallow beats its wings in one place. */
const [patience, slowly, ease, longest] = [600, 0.04, 220, 12000]

interface Flight {
  wood: SVGSVGElement
  start: Start
  ms: number
  beat: number
  rate: number
  sign?: SVGSVGElement
  way?: Voyage
  laid: ReturnType<typeof reel>
  /** The swallow is in other hands, and only the threads are still on their way. */
  given: boolean
}
let flight: Flight | undefined
/** Whoever takes the swallow over once the nest is in the menu. */
let taker: Keeper | undefined
let request = 0

const placeOf = (el: SVGGElement | null): Place | undefined => {
  const map = el?.getScreenCTM()
  return map ? { x: map.e, y: map.f, scale: map.a } : undefined
}
const threads = () => document.querySelector<SVGGElement>('.sky [data-moving]')
function wordsOf(): Box | undefined {
  const box = document.querySelector('.era p')?.getBoundingClientRect()
  return box?.width ? box : undefined
}
function goalOf(sign: SVGSVGElement): Goal | undefined {
  const place = placeOf(sign.querySelector<SVGGElement>('[data-home]'))
  const floor = sign.closest('.rail')?.getBoundingClientRect().bottom
  return place && floor ? { place, floor, title: wordsOf() } : undefined
}
/** The menu is there, so the swallow learns where it is flying to. */
function aim(now: Flight) {
  const sign = document.querySelector<SVGSVGElement>('.nest-mark')
  if (!sign) return
  sign.dataset.bare = 'true'
  const goal = now.ms >= ahead ? goalOf(sign) : undefined
  if (!goal) return
  const way = voyage(now.start, goal, now.ms)
  Object.assign(now, { sign, way, laid: reel({ start: now.start, goal, voyage: way }) })
}
function paint(now: Flight, bird: Stance) {
  const room = threads()
  if (!room) return
  const scale = now.laid.scale(now.ms)
  now.laid.draw(now.ms, bird).forEach((line, i) => room.children[i]?.setAttribute('d', ribbon(line, (widths[i] ?? 1) * scale)))
  room.style.display = 'inline'
  now.wood.dataset.nested = 'true'
  if (now.given || now.ms < clear) return
  roost.lead(bird)
  now.wood.dataset.away = 'true'
}
/** From the sign down to the person, past the words under the menu. */
function onward(keeper: Keeper, from: Stance, { way, ms }: { way: Voyage; ms: number }) {
  const map = (keeper.bird.parentElement as SVGGElement | null)?.getScreenCTM()
  if (!map) return
  const [a, b] = [way.body(ms - 6), way.body(ms + 6)]
  const speed: Spot = [(b[0] - a[0]) / 12 / map.a, (b[1] - a[1]) / 12 / map.d]
  const title = wordsOf()
  const by: Spot[] = title ? [[(b[0] + title.right) / 2, way.lane], [title.right + 36, way.lane + 8]] : []
  const local = by.map(([x, y]): Spot => [(x - map.e) / map.a, (y - map.f) / map.d])
  return homeward({ from, speed, by: local }, keeper.place)
}
/** The swallow goes on to its person. Where nobody waits for it, it is at home here. */
function hand({ way, ms }: Flight) {
  const last = roost.claim()
  const keeper = taker?.bird.isConnected ? taker : undefined
  taker = undefined
  if (!last) return
  const over = keeper && within(keeper.bird, last.seen)
  if (!way || !keeper || !over) {
    roost.take(last)
    return
  }
  const from = { ...last.pose, ...over }
  keeper.come(from, onward(keeper, from, { way, ms }))
  keeper.bird.style.visibility = ''
}
function step(now: Flight, gone: number) {
  const goal = now.way || now.ms < patience ? 1 : slowly
  now.rate += Math.max(-gone / ease, Math.min(gone / ease, goal - now.rate))
  now.ms += gone * now.rate
  now.beat += gone
  if (!now.way) aim(now)
}
/** Everything is where it belongs, or the page is no longer the same: the sign shows itself. */
function end() {
  cancelAnimationFrame(request)
  window.removeEventListener('resize', measure)
  const now = flight
  flight = undefined
  threads()?.style.removeProperty('display')
  delete document.querySelector<SVGSVGElement>('.nest-mark')?.dataset.bare
  if (now && !now.given) hand(now)
}
/** Before the menu is there, the crown may still move. Later nothing is where the way was laid. */
function measure() {
  const home = placeOf(flight?.wood.querySelector<SVGGElement>('[data-home]') ?? null)
  if (!flight || flight.way || !home) {
    end()
    return
  }
  flight.start = { home, edge }
  flight.laid = reel({ start: flight.start })
}
function run(now: Flight) {
  let last = performance.now()
  const next = () => {
    const time = performance.now()
    step(now, Math.min(frame, time - last))
    last = time
    if (now.sign ? !now.sign.isConnected : now.beat > longest) {
      end()
      return
    }
    paint(now, now.way ? now.way.stance(now.ms, now.beat) : climbing(now.start, now.ms, now.beat))
    if (now.way && !now.given && now.ms >= now.way.leave) {
      now.given = true
      hand(now)
    }
    if (now.ms >= now.laid.done) end()
    else request = requestAnimationFrame(next)
  }
  request = requestAnimationFrame(next)
}
/** The swallow leaves the nest of the first screen with a thread in its beak. `away` counts the seconds since. */
export function carry(wood: SVGSVGElement, away: number) {
  if (flight) {
    if (flight.ms < clear && away * 1000 < clear) flight.ms = flight.beat = Math.max(flight.ms, away * 1000)
    return
  }
  // Later than this it is already on its way without the nest, and a guest of the crown is not in the nest yet.
  if (away > 0.3 || wood.dataset.nested || wood.dataset.guest !== undefined) return
  const home = placeOf(wood.querySelector<SVGGElement>('[data-home]'))
  if (!home || !threads() || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const start = { home, edge }
  flight = { wood, start, ms: away * 1000, beat: away * 1000, rate: 1, laid: reel({ start }), given: false }
  window.addEventListener('resize', measure)
  run(flight)
}
/** Someone waits for the swallow. Tells whether it is on its way with the nest and will come. */
export function entrust(keeper: Keeper) {
  if (!flight || flight.given) return false
  keeper.bird.style.animation = 'none'
  taker = keeper
  return true
}
