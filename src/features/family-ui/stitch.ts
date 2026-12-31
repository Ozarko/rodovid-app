import { lemko, opillia, type Motif } from './motifs.ts'
import type { Tradition } from './tradition'

// Every person gets a stable pattern derived only from the record id.
// Patterns carry no meaning about the person.
// Softened like plant dyes, so the signs sit with the threads of the tree.
export const dyes = {
  red: '#a23a28',
  ember: '#c06a3a',
  saffron: '#cf9c56',
  cherry: '#74302d',
  spruce: '#4f5f4c',
  blue: '#47566b',
  soot: '#343036',
} as const
type Dye = keyof typeof dyes
type Skein = readonly [main: Dye, second: Dye, heart: Dye, eye: Dye]
export interface Stitches {
  color: string
  /** Distance from the centre, used to sew outwards. */
  ring: number
  width: number
  d: string
}
/** Half the counted grid: patterns span 17 by 17 stitches. */
export const reach = 8

const n = (value: number) => String(Math.round(value * 100) / 100)
function cross(x: number, y: number) {
  return `M${n(x - 0.36)} ${n(y - 0.36)}l.72 .72m0-.72l-.72 .72`
}
class Work {
  readonly groups = new Map<string, Stitches>()
  readonly skein: Skein
  constructor(skein: Skein) {
    this.skein = skein
  }
  add(index: 0 | 1 | 2 | 3, ring: number, d: string, width = 0.34) {
    const color = dyes[this.skein[index]]
    const key = [color, ring, width].join()
    const group = this.groups.get(key) ?? { color, ring, width, d: '' }
    group.d += d
    this.groups.set(key, group)
  }
  /** Counted motifs read the far and near distance from the centre, so all eight directions mirror. */
  count(motif: Motif) {
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        const far = Math.max(Math.abs(x), Math.abs(y))
        const index = motif(far, Math.min(Math.abs(x), Math.abs(y)))
        if (index !== undefined) this.add(index, far, cross(x, y))
      }
    }
  }
  /** Straight satin stitches laid around a centre: a full or a half moon. */
  moon(index: 0 | 1 | 2 | 3, [inner, outer]: [number, number], y = 0, half: -1 | 0 | 1 = 0) {
    const turn = half ? Math.PI : Math.PI * 2
    const count = Math.round((turn * outer) / 1.15)
    for (let i = 0; i < count; i++) {
      const angle = ((i + 0.5) / count) * turn + (half < 0 ? Math.PI : 0)
      const at = (r: number) => `${n(Math.cos(angle) * r)} ${n(y + Math.sin(angle) * r)}`
      this.add(index, Math.round(outer), `M${at(inner)}L${at(outer)}`, 0.62)
    }
  }
}
type Pattern = (work: Work) => void

const counted = (motif: Motif): Pattern => {
  return (work) => {
    work.count(motif)
  }
}
const fullMoon: Pattern = (work) => {
  work.moon(1, [0.7, 2.2])
  work.moon(0, [3, 6.4])
  work.moon(0, [7.2, 7.7])
}
const ringedMoon: Pattern = (work) => {
  work.moon(1, [0.6, 1.8])
  work.moon(0, [2.5, 4.3])
  work.moon(0, [5, 7.6])
}
// Half moons always come with the broken line called kryvulia.
const halfMoons: Pattern = (work) => {
  for (const side of [-1, 1] as const) {
    work.moon(1, [0.4, 1.5], side * 1.7, side)
    work.moon(0, [2.2, 6], side * 1.7, side)
  }
  const points = Array.from({ length: 17 }, (_, i) => `${n(i - 8)} ${i % 2 ? '-.6' : '.6'}`)
  work.add(1, 2, 'M' + points.join('L'), 0.42)
}

/** "Sonechko": a rosette of satin stitches. */
const sun: Pattern = (work) => {
  work.moon(1, [0.5, 1.7])
  work.moon(0, [2.4, 4.6])
  work.moon(1, [5.4, 6])
  work.moon(0, [6.6, 7.7])
}
const pair = (main: Dye, second: Dye): Skein => [main, second, second, second]
const sober = [pair('red', 'blue'), pair('blue', 'red'), pair('red', 'soot'), pair('soot', 'red')]
// The dyes named for the rhombuses near Halych: black, cherry, green and yellow.
const halych: Skein[] = [
  ['soot', 'cherry', 'spruce', 'saffron'],
  ['cherry', 'soot', 'saffron', 'spruce'],
  ['spruce', 'cherry', 'saffron', 'soot'],
  ['soot', 'red', 'saffron', 'cherry'],
]
const horodok = [pair('red', 'soot'), pair('red', 'blue'), pair('cherry', 'soot')]
interface Look {
  pattern: Pattern
  skein: Skein
}
const every = (patterns: readonly Pattern[], skeins: readonly Skein[]) =>
  patterns.flatMap((pattern) => skeins.map((skein): Look => ({ pattern, skein })))
const looks: Record<Tradition, readonly Look[]> = {
  opillia: [...every(opillia.map(counted), halych), ...every([fullMoon, halfMoons, ringedMoon, sun], horodok)],
  lemko: every(lemko.map(counted), sober),
}

export function hash(id: string) {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return (h ^ (h >>> 13)) >>> 0
}
const lookOf = (id: string, tradition: Tradition) => hash(id) % looks[tradition].length
/** The two thread colours a person passes on to their children. */
export function threadOf(id: string, tradition: Tradition): [string, string] {
  const [main, second] = looks[tradition][lookOf(id, tradition)]?.skein ?? pair('red', 'soot')
  return [dyes[main], dyes[second]]
}
const sewn = new Map<string, Stitches[]>()
/** Stitches of one person, grouped by colour and distance from the centre. */
export function stitch(id: string, tradition: Tradition): Stitches[] {
  const at = lookOf(id, tradition)
  const key = tradition + String(at)
  const known = sewn.get(key)
  if (known) return known
  const { pattern, skein } = looks[tradition][at] ?? { pattern: fullMoon, skein: pair('red', 'soot') }
  const work = new Work(skein)
  pattern(work)
  const result = [...work.groups.values()].sort((a, b) => a.ring - b.ring)
  sewn.set(key, result)
  return result
}
