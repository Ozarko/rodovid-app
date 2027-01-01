import { acts, perform, type Motion } from './perching.ts'
import { home, rest, type Seat, type Stance } from './stance.ts'
import { crossing } from './swoop.ts'

/** A place where the swallow may sit for a while. `turn` tells which way it looks. */
export type Spot = Pick<Stance, 'x' | 'y' | 'size' | 'turn'>
type Deed = keyof typeof acts
/** What it does with the young in the nest. */
export const cares = {
  feed: ['feed', 'glance'],
  tidy: ['peck', 'glance', 'peck'],
  watch: ['glance', 'preen'],
} satisfies Record<string, Deed[]>
/** What it does where it only stops on its way. */
export const stops = {
  look: ['glance', 'tail', 'glance'],
  groom: ['preen', 'glance'],
  idle: ['stretch', 'tail', 'glance'],
} satisfies Record<string, Deed[]>
export type Errand = keyof typeof cares | keyof typeof stops

/** One of these, but never what it did the last time. */
export function other<T>(all: readonly T[], last: T | undefined, random: () => number) {
  const rest = all.filter((one) => one !== last)
  return rest[Math.min(rest.length - 1, Math.floor(random() * rest.length))]
}
/** It waits a little between two things. */
const calm = 650
export function stay(there: Stance, deeds: readonly Deed[]) {
  const seat: Seat = { ...home, side: there.turn < 0 ? -1 : 1 }
  const own = rest(seat)
  const scale = there.size / own.size
  const parts = deeds.map((name) => perform(acts[name], seat, 1.15))
  const time = parts.reduce((sum, part) => sum + part.time + calm, calm)
  const at = (ms: number): Stance => {
    let left = ms - calm
    for (const part of parts) {
      if (left < 0) return there
      if (left < part.time) {
        const now = part.at(left)
        return { ...now, x: there.x + (now.x - own.x) * scale, y: there.y + (now.y - own.y) * scale, size: there.size }
      }
      left -= part.time + calm
    }
    return there
  }
  return { time, at }
}
/** Over to another place, a while there, and back to its own. */
export function outing(seat: Seat, spot: Spot, errand: Errand, ceiling?: number): Motion {
  const start = rest(seat)
  const there: Stance = { ...rest(home), ...spot }
  const out = crossing(start, there, { ceiling })
  const back = crossing(there, start, { ceiling })
  const pause = stay(there, { ...cares, ...stops }[errand])
  const time = out.time + pause.time + back.time
  const at = (ms: number) => {
    if (ms < out.time) return out.at(ms)
    const gone = ms - out.time
    if (gone < pause.time) return pause.at(gone)
    return ms < time ? back.at(gone - pause.time) : start
  }
  return { time, seat, flying: true, at }
}
