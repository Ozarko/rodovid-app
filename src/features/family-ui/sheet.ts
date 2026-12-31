import { boughs } from './boughs'
import { circleOf } from './circle'
import type { Graph, Node } from './graph'
import { layout } from './layout'

function drawn(graph: Graph, current: Node) {
  const circle = circleOf(graph, current)
  const cloth = layout(circle, current)
  return {
    circle,
    network: { ...cloth, threads: boughs(cloth) },
    // Read row by row. The order never depends on the choice, so nobody is taken off the tree.
    points: [...cloth.points].sort((a, b) => a.generation - b.generation || a.x - b.x),
  }
}
const ready = new WeakMap<Graph, { id: string; sheet: ReturnType<typeof drawn> }>()
/** Everyone around a person in their places. The last one is kept, so the first screen can prepare it for the flight. */
export function sheetOf(graph: Graph, current: Node) {
  const last = ready.get(graph)
  if (last?.id === current.id) return last.sheet
  const sheet = drawn(graph, current)
  ready.set(graph, { id: current.id, sheet })
  return sheet
}
