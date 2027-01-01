import { clamp, rest, smooth, type Seat, type Stance } from './stance.ts'

/** One movement: where the swallow is after so many milliseconds, and where it sits in the end. */
export interface Motion {
  time: number
  seat: Seat
  /** In flight the way itself starts where the bird is, so only its pose has to be led over. */
  flying?: boolean
  at: (ms: number) => Stance
}
type Part = Exclude<keyof Stance, 'x' | 'y' | 'size' | 'turn'> | 'out' | 'up'
type Track = readonly (readonly [ms: number, value: number])[]
type Act = Partial<Record<Part, Track>>

/** Value of a track: it waits in every mark and passes softly to the next one. */
export function reading(track: Track, ms: number) {
  let [before, value] = track[0] ?? [0, 0]
  for (const [time, next] of track) {
    if (ms < time) return value + (next - value) * smooth((ms - before) / (time - before))
    ;[before, value] = [time, next]
  }
  return value
}
/* Every track ends in rest: 0, and 1 for `look`. `out` leads away from the portrait. */
export const acts = {
  /** Bends down to the young twice and looks around in between. */
  feed: {
    nod: [[0, 0], [700, -26], [1500, -26], [2100, 6], [2900, 6], [3500, -20], [4000, -20], [4600, 0]],
    tilt: [[0, 0], [700, -7], [1500, -7], [2200, 0], [2900, 0], [3500, -5], [4000, -5], [4600, 0]],
    flick: [[0, 0], [700, 3], [1500, 3], [2200, 0]],
  },
  /** Two quick pecks at the threads under its breast, a pause to look, one more. */
  peck: {
    tilt: [[0, 0], [220, -9], [980, -9], [1180, -3], [1650, -3], [1800, -10], [2000, -10], [2350, 0]],
    nod: [[0, 0], [240, -34], [330, -62], [450, -34], [540, -60], [680, -30], [980, -30], [1150, 6], [1650, 6], [1800, -34], [1900, -62], [2020, -30], [2350, 0]],
    flick: [[0, 0], [260, -5], [980, -5], [1200, 0]],
  },
  /** Takes one thread, leans back twice with it and lets it go. */
  tug: {
    nod: [[0, 0], [260, -26], [420, -26], [560, -4], [760, -4], [1050, 14], [1250, 9], [1650, 20], [2050, 20], [2130, 10], [2500, -14], [3000, -14], [3300, 0]],
    tilt: [[0, 0], [560, 0], [760, 0], [1050, 9], [1250, 6], [1650, 15], [2050, 15], [2200, 6], [2600, 0]],
    out: [[0, 0], [760, 0], [1050, 2], [1650, 4.5], [2050, 4.5], [2300, 0]],
    crane: [[0, 0], [560, 2], [2050, 2], [2200, 0]],
    flick: [[0, 0], [760, 0], [1050, 8], [1650, 13], [2050, 13], [2300, 0]],
    lift: [[0, 0], [1300, 0], [1650, 0.1], [2050, 0.1], [2130, 0.22], [2420, 0]],
    thread: [[0, 0], [420, 0], [640, 1], [2500, 1], [3100, 0]],
    pull: [[0, 0], [560, 0], [760, 1], [2060, 1], [2300, 0]],
    shut: [[0, 0], [2550, 0], [2620, 1], [2700, 0]],
  },
  /** A thread has come loose. It considers it, draws it back and presses it down. */
  mend: {
    thread: [[0, 0], [300, 1], [3300, 1], [3900, 0]],
    slack: [[0, 0], [100, 0], [900, 1], [1900, 1], [2500, 0]],
    nod: [[0, 0], [700, 0], [880, 14], [1450, 14], [1700, 6], [1900, 6], [2500, -14], [2700, 2], [2800, -20], [2930, 2], [3040, -20], [3200, 0], [3700, 6], [4000, 0]],
    look: [[0, 1], [700, 1], [880, 0.72], [1300, 0.72], [1450, 1]],
    crane: [[0, 0], [1450, 0], [1700, 3], [1900, 3], [2500, 0]],
    tilt: [[0, 0], [1450, 0], [1750, 8], [1900, 8], [2500, -5], [3040, -5], [3300, 0]],
    pull: [[0, 0], [1700, 0], [1900, 1], [2350, 1], [2550, 0]],
    flick: [[0, 0], [1500, 0], [1800, -6], [2600, 5], [3200, 0]],
  },
  /** Bends over the edge to look down at the person, then up at the one who is watching. */
  lean: {
    tilt: [[0, 0], [650, -22], [1900, -22], [2450, 3], [3700, 3], [4100, 0]],
    nod: [[0, 0], [600, -30], [1150, -30], [1290, -40], [1900, -40], [2350, 8], [3000, 8], [3120, 15], [3700, 15], [4000, 0]],
    look: [[0, 1], [2150, 1], [2400, 0.45], [3700, 0.45], [3950, 1]],
    crane: [[0, 0], [650, 3], [1900, 3], [2400, 0]],
    flick: [[0, 0], [650, -12], [1900, -12], [2400, 0]],
    shut: [[0, 0], [2720, 0], [2790, 1], [2880, 0]],
  },
  /** Lifts a wing a little and draws the beak along the feathers under it. */
  preen: {
    lift: [[0, 0], [450, 0.2], [2900, 0.2], [3080, 0.42], [3420, 0]],
    look: [[0, 1], [300, 1], [620, -0.9], [2650, -0.9], [2950, 1]],
    nod: [[0, 0], [300, 6], [640, 30], [900, 40], [1040, 27], [1220, 42], [1360, 28], [1800, 28], [1960, 44], [2100, 30], [2280, 44], [2650, 26], [2950, 4], [3500, 0]],
    crane: [[0, 0], [300, 0], [640, -4], [2650, -4], [2950, 0]],
    tilt: [[0, 0], [600, 5], [2650, 5], [3000, 0]],
    puff: [[0, 0], [600, 0.45], [2700, 0.45], [3000, 0.9], [3500, 0]],
    shut: [[0, 0], [700, 0], [850, 0.7], [2400, 0.7], [2600, 0]],
  },
  /** Shakes out both wings without leaving its place. */
  flutter: {
    lift: [[0, 0], [130, 0.72], [220, 0.12], [310, 0.8], [400, 0.14], [490, 0.76], [580, 0.12], [680, 0.55], [960, 0]],
    up: [[0, 0], [200, 1.5], [580, 1.5], [860, 0]],
    tilt: [[0, 0], [150, 5], [600, 5], [950, 0]],
    flick: [[0, 0], [160, -7], [600, 4], [760, -4], [1000, 0]],
  },
  /** Turns the head back over its shoulder, then tilts it to listen. */
  glance: {
    look: [[0, 1], [170, -0.85], [1150, -0.85], [1320, 1]],
    nod: [[0, 0], [170, -20], [700, -20], [790, -31], [1150, -31], [1320, 10], [2100, 10], [2240, 0]],
    shut: [[0, 0], [860, 0], [930, 1], [1010, 0]],
  },
  tail: {
    flick: [[0, 0], [90, -13], [230, 6], [330, -9], [520, 0]],
    nod: [[0, 0], [120, 5], [600, 5], [800, 0]],
    shut: [[0, 0], [500, 0], [570, 1], [650, 0]],
  },
  /** One long stretch with wings raised and the neck drawn out. */
  stretch: {
    lift: [[0, 0], [900, 0.62], [1400, 0.66], [2200, 0]],
    tilt: [[0, 0], [900, -8], [1400, -8], [2100, 0]],
    nod: [[0, 0], [900, 12], [1400, 12], [2100, 0]],
    crane: [[0, 0], [900, 3], [1400, 3], [2100, 0]],
    flick: [[0, 0], [900, 7], [1400, 7], [2200, 0]],
  },
  /** At night it only half wakes: shakes the feathers, or opens its eyes for a moment. */
  ruffle: {
    puff: [[0, 1], [700, 1.5], [1500, 1.5], [2600, 0]],
    lift: [[0, 0], [600, 0.1], [760, 0.02], [920, 0.1], [1080, 0.02], [1240, 0.08], [1700, 0]],
    shut: [[0, 1], [1900, 1], [2300, 0]],
    nod: [[0, -20], [1500, -12], [2600, 0]],
  },
  peep: {
    puff: [[0, 1], [2800, 0.8], [3600, 0]],
    shut: [[0, 1], [500, 0.3], [2400, 0.3], [3000, 0]],
    nod: [[0, -20], [700, 2], [1100, 2], [1450, -20], [2200, -20], [2600, 4], [3600, 0]],
    look: [[0, 1], [1100, 1], [1450, -0.7], [2200, -0.7], [2600, 1]],
  },
} satisfies Record<string, Act>

export function perform(act: Act, seat: Seat, pace = 1): Motion {
  const calm = rest(seat)
  const tracks = Object.entries(act) as [Part, Track][]
  const time = Math.max(...tracks.map(([, track]) => track.at(-1)?.[0] ?? 0))
  const at = (ms: number) => {
    const now = { ...calm }
    for (const [part, track] of tracks) {
      const value = reading(track, ms / pace)
      if (part === 'out') now.x += value * seat.side
      else if (part === 'up') now.y -= value
      else now[part] = value
    }
    return now
  }
  return { time: time * pace, seat, at }
}
/** Lowest and highest place where it may stay. Any higher it would reach the words above. */
export const range = [0.45, 0.8] as const
const stride = 0.075
/** Small steps along the curve of the threads. Downwards it turns round and walks away from the top. */
export function walk(from: Seat, to: number): Motion {
  const { side, angle } = from
  const steps = Math.max(2, Math.round(Math.abs(to - angle) / stride))
  const [ahead, turn, step] = [to > angle ? 1 : -1, to > angle ? 0 : 240, 230]
  const seat = { ...from, angle: to }
  const time = turn * 2 + steps * step + 200
  const at = (ms: number) => {
    if (ms >= time) return rest(seat)
    const gone = clamp((ms - turn) / step, 0, steps)
    const part = gone % 1
    const now = rest({ ...from, angle: angle + ((to - angle) * (Math.floor(gone) + smooth(part * 1.5))) / steps })
    const busy = smooth(ms / 200) * smooth((time - ms) / 200)
    now.y -= 1.1 * Math.sin(Math.PI * clamp(part * 1.5))
    now.crane = busy * 2.2 * Math.cos(2 * Math.PI * part)
    now.tilt = busy * ahead * 7
    now.flick = busy * 2 * Math.sin(2 * Math.PI * part)
    if (ahead < 0) now.turn = side * (1 - 2 * smooth(ms / turn) * smooth((time - ms) / turn))
    return now
  }
  return { time, seat, at }
}
/** Asleep: feathers puffed, eyes shut, one slow breath in five seconds. */
export function dozing(seat: Seat, ms: number): Stance {
  const breath = (1 - Math.cos((ms / 5000) * 2 * Math.PI)) / 2
  return { ...rest(seat), puff: 1 + 0.35 * breath, shut: 1, nod: -20 + 2 * breath, crane: -3, tilt: 4, flick: 5 }
}
export const asleep = (hour: number) => hour >= 22 || hour < 6

const small = ['tug', 'peck', 'mend', 'lean', 'walk', 'preen', 'flutter', 'glance', 'tail', 'stretch'] as const
const great = ['cross', 'under', 'loop', 'visit', 'roam'] as const
/** Flights that lead away from its person, to the nest or to another picture. */
const afar: readonly Idea[] = ['visit', 'roam']
const nightly = ['ruffle', 'peep'] as const
export type Idea = (typeof small)[number] | (typeof great)[number] | (typeof nightly)[number]
const often: Partial<Record<Idea, number>> = { tug: 3, lean: 3, peck: 2, walk: 2, mend: 2, cross: 6, under: 3, loop: 3, visit: 6, roam: 6 }
export const isGreat = (idea: Idea) => (great as readonly Idea[]).includes(idea)

interface Mood {
  last?: Idea | undefined
  night: boolean
  /** Long enough since the last flight. */
  rested: boolean
  /** Where it could fly to now. */
  open?: readonly Idea[]
  /** It has only just come and wants to look around. */
  eager?: boolean
}
/** What it does next. Never the same thing twice in a row. */
export function choose({ last, night, rested, open = [], eager = false }: Mood, random: () => number): Idea {
  const all: readonly Idea[] = night ? nightly : rested ? [...small, ...great] : small
  const ideas = all.filter((idea) => idea !== last && (afar.includes(idea) ? open.includes(idea) : !eager || !open.length))
  const weight = (idea: Idea) => often[idea] ?? 1
  let left = random() * ideas.reduce((sum, idea) => sum + weight(idea), 0)
  return ideas.find((idea) => (left -= weight(idea)) < 0) ?? ideas[0] ?? 'glance'
}
/** Milliseconds of stillness between two movements. */
export const pause = (night: boolean, random: () => number) =>
  night ? 14_000 + random() * 22_000 : 3000 + random() * 6000
/** And between two flights. */
export const respite = 38_000
