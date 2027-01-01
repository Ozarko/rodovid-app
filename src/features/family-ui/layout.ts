import type { Graph, Node } from './graph'
import { groupsOf } from './certainty.ts'
import type { Thread } from './strand'

// Elders stand at the roots and children in the crown. Positions depend on the family only:
// the chosen person just makes the neighbours on the same bough step aside.
/** Between two rows a bough needs room for a wide bend, also above the large name of the chosen person. */
export const row = 380
export const beside = 190
/** With more people than this on one cloth the boughs are long, so they need taller rows, and the rest is drawn lightly. */
export const many = 150
const tall = 520
const apart = 220
const aside = 150
/** Radius of a portrait. It is one for everybody: the chosen person is told apart by the name and the place. */
export const radius = 52
const sweeps = 14

type Generations = Map<string, number>
export interface Point {
  p: Node
  /** Parents are -1, children 1. They stand below and above the chosen person. */
  generation: number
  x: number
  y: number
  near: boolean
  /** Stands beside the tree of the chosen person, without a thread to it. */
  apart?: boolean
}
export interface Link {
  source: Point
  target: Point
  partner: boolean
}
export interface Network {
  points: Point[]
  links: Link[]
  threads?: Thread[]
}
function reachable(graph: Graph, start: string): Generations {
  const depth: Generations = new Map([[start, 0]])
  for (const [id, d] of depth) {
    const node = graph.get(id)
    if (!node) continue
    const visit = (ids: Set<string>, step: number) => {
      for (const next of ids) if (!depth.has(next)) depth.set(next, d + step)
    }
    visit(node.partners, 0)
    visit(node.parents, -1)
    visit(node.children, 1)
  }
  return depth
}
/** Partners of one generation travel together as a single unit. */
function household(graph: Graph, depth: Generations, first: string, taken: Set<string>) {
  const unit = [first]
  taken.add(first)
  for (const id of unit) {
    for (const next of graph.get(id)?.partners ?? []) {
      if (taken.has(next) || depth.get(next) !== depth.get(first)) continue
      taken.add(next)
      unit.push(next)
    }
  }
  return unit
}
function rowsOf(graph: Graph, depth: Generations) {
  const rows = new Map<number, string[][]>()
  const taken = new Set<string>()
  for (const [id, d] of depth) {
    if (taken.has(id)) continue
    const units = rows.get(d) ?? []
    units.push(household(graph, depth, id, taken))
    rows.set(d, units)
  }
  return [...rows].sort(([a], [b]) => a - b).map(([, units]) => units)
}
const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/** Closest positions to the wishes that keep every neighbour at its distance. */
function settle(wishes: number[], gaps: number[]) {
  const blocks: { sum: number; count: number }[] = []
  let offset = 0
  const offsets = wishes.map((_, i) => (offset += i ? (gaps[i] ?? apart) : 0))
  wishes.forEach((wish, i) => {
    let block = { sum: wish - (offsets[i] ?? 0), count: 1 }
    for (let last = blocks.at(-1); last && last.sum / last.count > block.sum / block.count; last = blocks.at(-1)) {
      blocks.pop()
      block = { sum: block.sum + last.sum, count: block.count + last.count }
    }
    blocks.push(block)
  })
  const settled = blocks.flatMap(({ sum, count }) => Array<number>(count).fill(sum / count))
  return settled.map((value, i) => value + (offsets[i] ?? 0))
}

class Loom {
  readonly at = new Map<string, number>()
  readonly graph: Graph
  readonly rows: string[][][]
  constructor(graph: Graph, rows: string[][][]) {
    this.graph = graph
    this.rows = rows
    for (const units of rows)
      this.place(
        units,
        units.flat().map((_, i) => i * beside),
      )
  }
  place(units: string[][], wishes: number[]) {
    const gaps = units.flatMap((unit) => unit.map((_, i) => (i ? beside : apart)))
    const spots = settle(wishes, gaps)
    units.flat().forEach((id, i) => this.at.set(id, spots[i] ?? 0))
  }
  wish(id: string, up: boolean, down: boolean) {
    const node = this.graph.get(id)
    const kin = [...(up ? (node?.parents ?? []) : []), ...(down ? (node?.children ?? []) : [])]
    const spots = kin.flatMap((next) => this.at.get(next) ?? [])
    return spots.length ? mean(spots) : undefined
  }
  sweep(units: string[][], up: boolean, down: boolean) {
    const wishes = new Map<string, number>()
    const centre = new Map<string[], number>()
    for (const unit of units) {
      const known = unit.flatMap((id) => this.wish(id, up, down) ?? [])
      const middle = known.length ? mean(known) : mean(unit.map((id) => this.at.get(id) ?? 0))
      centre.set(unit, middle)
      for (const id of unit) wishes.set(id, this.wish(id, true, false) ?? middle)
      if (unit.length === 2) unit.sort((a, b) => (wishes.get(a) ?? 0) - (wishes.get(b) ?? 0))
    }
    units.sort((a, b) => (centre.get(a) ?? 0) - (centre.get(b) ?? 0))
    const targets = units.flatMap((unit) =>
      unit.map((_, i) => (centre.get(unit) ?? 0) + (i - (unit.length - 1) / 2) * beside),
    )
    this.place(units, targets)
  }
  weave() {
    for (let i = 0; i < sweeps; i++) {
      const down = i % 2 === 0
      const last = i > sweeps - 4
      const order = down ? this.rows : [...this.rows].reverse()
      for (const units of order) this.sweep(units, last || down, last || !down)
    }
    return this.at
  }
}

function follow(graph: Graph, start: string, side: 'parents' | 'children') {
  const line = new Set([start])
  for (const id of line) graph.get(id)?.[side].forEach((next) => line.add(next))
  return line
}
/** Direct ancestors and descendants, partners, brothers and sisters. */
function closeKin(graph: Graph, current: Node) {
  const kin = new Set([...follow(graph, current.id, 'parents'), ...follow(graph, current.id, 'children')])
  current.partners.forEach((id) => kin.add(id))
  for (const parent of current.parents) graph.get(parent)?.children.forEach((id) => kin.add(id))
  return kin
}

interface Cloth {
  depth: Generations
  at: Map<string, number>
  lift: Map<string, number>
}
/** A living bough is never level: couples stand a little higher or lower, and the crown hangs at its edges. */
function lifts(graph: Graph, depth: Generations, at: Map<string, number>) {
  const centre = mean([...at.values()])
  return new Map(
    [...depth].map(([id, d]) => {
      const couple = [id, ...(graph.get(id)?.partners ?? [])].filter((other) => depth.get(other) === d)
      const name = couple.reduce((a, b) => (a < b ? a : b))
      let seed = 7
      for (let i = 0; i < name.length; i++) seed = (seed * 31 + name.charCodeAt(i)) % 997
      const x = mean(couple.map((other) => at.get(other) ?? 0))
      return [id, (seed / 997 - 0.5) * 64 + Math.min(70, ((x - centre) / 420) ** 2 * 22)]
    }),
  )
}
const cloths = new WeakMap<Graph, Cloth[]>()
/** Every member of a branch shares one cloth, whoever is chosen first. */
function clothOf(graph: Graph, id: string): Cloth {
  const known = cloths.get(graph) ?? []
  const found = known.find(({ depth }) => depth.has(id))
  if (found) return found
  let first = id
  for (const next of reachable(graph, id).keys()) if (next < first) first = next
  const depth = reachable(graph, first)
  const at = new Loom(graph, rowsOf(graph, depth)).weave()
  const cloth = { depth, at, lift: lifts(graph, depth, at) }
  cloths.set(graph, [...known, cloth])
  return cloth
}

/** Room between the tree and those who stand beside it, and between them. */
const aisles = [900, 420]
interface Plot extends Cloth {
  dx: number
  step: number
}
const plots = new WeakMap<Graph, Plot[]>()
/** Every group has its place beside the largest one, whoever is chosen. Rows are shared, so the trees stand level. */
function orchard(graph: Graph): Plot[] {
  const known = plots.get(graph)
  if (known) return known
  const middle = ({ depth }: Cloth) => (Math.min(...depth.values()) + Math.max(...depth.values())) / 2
  const all: Plot[] = []
  let edge = 0
  for (const group of groupsOf(graph)) {
    const cloth = clothOf(graph, [...group][0] ?? '')
    const [first] = all
    const xs = [...cloth.at.values()]
    const dx = first ? edge + (aisles[Math.min(all.length, 2) - 1] ?? 0) - Math.min(...xs) : 0
    all.push({ ...cloth, dx, step: first ? Math.round(middle(first) - middle(cloth)) : 0 })
    edge = Math.max(...xs) + dx
  }
  plots.set(graph, all)
  return all
}
/** People of the other groups, measured from the chosen one. */
function neighbours(graph: Graph, current: Node, high: number): Point[] {
  const all = orchard(graph)
  const home = all.find(({ depth }) => depth.has(current.id))
  if (!home) return []
  const middle = (home.at.get(current.id) ?? 0) + home.dx
  const level = (home.depth.get(current.id) ?? 0) + home.step
  return all
    .filter((plot) => plot !== home)
    .flatMap(({ depth, at, lift, dx, step }) =>
      [...depth].flatMap(([id, d]): Point[] => {
        const p = graph.get(id)
        if (!p) return []
        const generation = d + step - level
        const y = (lift.get(id) ?? 0) - generation * high - (home.lift.get(current.id) ?? 0)
        return [{ p, generation, x: (at.get(id) ?? 0) + dx - middle, y, near: false, apart: true }]
      }),
    )
}

/** `everyone` adds those who are not connected to the chosen person. */
export function layout(graph: Graph, current: Node, everyone = false): Network {
  const { depth, at, lift } = clothOf(graph, current.id)
  const kin = closeKin(graph, current)
  const high = (everyone ? graph : depth).size > many ? tall : row
  const level = depth.get(current.id) ?? 0
  const middle = at.get(current.id) ?? 0
  const ids = [current.id, ...[...depth.keys()].filter((id) => id !== current.id)]
  const points = ids.flatMap((id): Point[] => {
    const p = graph.get(id)
    const d = depth.get(id) ?? 0
    if (!p) return []
    const x = (at.get(id) ?? 0) - middle
    return [
      {
        p,
        generation: d - level,
        x: x + (d === level ? Math.sign(x) * aside : 0),
        y: id === current.id ? 0 : (level - d) * high + (lift.get(id) ?? 0) - (lift.get(current.id) ?? 0),
        near: kin.has(id),
      },
    ]
  })
  if (everyone) points.push(...neighbours(graph, current, high))
  const byId = new Map(points.map((point) => [point.p.id, point]))
  const links = points.flatMap((source) =>
    [...source.p.parents, ...[...source.p.partners].filter((id) => id < source.p.id)].flatMap((id) => {
      const target = byId.get(id)
      return target ? [{ source, target, partner: source.p.partners.has(id) }] : []
    }),
  )
  return { points, links }
}
