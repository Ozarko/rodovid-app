import type { Sway } from './sway'
import type { Perch } from './yarn'

export type Spot = readonly [x: number, y: number]
export interface Thread {
  /** Stays the same for the same people, so a thread can be followed from cloth to cloth. */
  key: string
  points: Spot[]
  color: string
  width: number
  /** Only twigs and leaves move. */
  sway?: Sway
  root?: boolean
  /** Where a twig sits, so that it can travel with its bough. */
  perch?: Perch
  /** The ring around the chosen person. */
  heart?: boolean
  /** Threads that touch the chosen person. */
  lit: boolean
}
/** The dyes of the first tree. */
const ink = ['#343036', '#534440', '#322f32', '#816456']
const copper = ['#a44628', '#ca7445', '#86381e', '#d79868']

/** The same branch always grows the same way. */
export function chance(key: string) {
  let seed = 7
  for (let i = 0; i < key.length; i++) seed = (seed * 31 + key.charCodeAt(i)) % 2147483647
  seed = (seed % 2147483646) + 1
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 3; i++) next()
  return next
}
export const dye = (warm: boolean, random: () => number) => (warm ? copper : ink)[Math.floor(random() * 4)] ?? '#343036'

type Curve = readonly [Spot, Spot, Spot, Spot]
/** With an ease above one the points stand closer together at the start. */
export function bezier([a, b, c, d]: Curve, steps: number, ease = 1): Spot[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = (i / steps) ** ease
    const u = 1 - t
    const mix = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]
    return [mix(0), mix(1)] as const
  })
}
interface Plait {
  amplitude: number
  phase: number
  turns: number
}
/** Lets one strand wander across its bough and come back at both ends. */
export function wander(path: Spot[], { amplitude, phase, turns }: Plait): Spot[] {
  const last = path.length - 1
  return path.map((spot, i) => {
    const a = path[Math.max(0, i - 1)] ?? spot
    const b = path[Math.min(last, i + 1)] ?? spot
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const t = i / last
    const off = amplitude * Math.sin(phase + t * turns * Math.PI * 2) * (0.3 + 0.7 * Math.sin(Math.PI * t))
    return [spot[0] - ((b[1] - a[1]) / size) * off, spot[1] + ((b[0] - a[0]) / size) * off]
  })
}
