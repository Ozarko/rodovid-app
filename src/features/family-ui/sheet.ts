import { boughs } from './boughs'
import { circleOf, clanOf } from './circle'
import type { Graph, Node } from './graph'
import { layout } from './layout'
import { reachNow, type Reach } from './reach'

const around: Record<Reach, (graph: Graph, current: Node) => Graph> = { line: circleOf, clan: clanOf, all: (graph) => graph }
function drawn(graph: Graph, current: Node, reach: Reach) {
  const circle = around[reach](graph, current)
  const cloth = layout(circle, current, reach === 'all')
  return {
    circle,
    network: { ...cloth, threads: boughs(cloth) },
    // Read row by row. The order never depends on the choice, so nobody is taken off the tree.
    points: [...cloth.points].sort((a, b) => a.generation - b.generation || a.x - b.x),
  }
}
const ready = new WeakMap<Graph, { id: string; reach: Reach; sheet: ReturnType<typeof drawn> }>()
/** Everyone around a person in their places. The last one is kept, so the first screen can prepare it for the flight. */
export function sheetOf(graph: Graph, current: Node, reach = reachNow()) {
  const last = ready.get(graph)
  if (last?.id === current.id && last.reach === reach) return last.sheet
  const sheet = drawn(graph, current, reach)
  ready.set(graph, { id: current.id, reach, sheet })
  return sheet
}
