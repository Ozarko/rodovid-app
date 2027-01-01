import { finish, growing } from './boughs'
import { circleOf, clanOf } from './circle'
import type { Graph, Node } from './graph'
import { layout } from './layout'
import { reachNow, type Reach } from './reach'

const around: Record<Reach, (graph: Graph, current: Node) => Graph> = { line: circleOf, clan: clanOf, all: (graph) => graph }
function* drawing(graph: Graph, current: Node, reach: Reach) {
  const circle = around[reach](graph, current)
  yield
  const cloth = layout(circle, current, reach === 'all')
  yield
  return {
    circle,
    network: { ...cloth, threads: yield* growing(cloth) },
    // Read row by row. The order never depends on the choice, so nobody is taken off the tree.
    points: [...cloth.points].sort((a, b) => a.generation - b.generation || a.x - b.x),
  }
}
type Sheet = ReturnType<typeof finish<ReturnType<typeof drawing> extends Generator<undefined, infer T> ? T : never>>
interface Ready {
  id: string
  reach: Reach
  sheet: Sheet
}
/** The one on the screen and the one that is about to replace it. */
const ready = new WeakMap<Graph, Ready[]>()
const found = (graph: Graph, id: string, reach: Reach) => ready.get(graph)?.find((one) => one.id === id && one.reach === reach)?.sheet
function keep(graph: Graph, one: Ready) {
  ready.set(graph, [one, ...(ready.get(graph) ?? [])].slice(0, 2))
  return one.sheet
}
/** Everyone around a person in their places. The last ones are kept, so the first screen can prepare one for the flight. */
export function sheetOf(graph: Graph, current: Node, reach = reachNow()) {
  return found(graph, current.id, reach) ?? keep(graph, { id: current.id, reach, sheet: finish(drawing(graph, current, reach)) })
}
/** So many milliseconds of work leave room for a frame. */
const breath = 6
const pause = () => new Promise((resume) => setTimeout(resume))
let latest = 0
/**
 * Draws the next sheet piece by piece while the screen goes on moving. A large family takes long enough to be felt.
 * Answers whether it is still wanted: another choice may have come meanwhile.
 */
export async function prepare(graph: Graph, current: Node, reach = reachNow()) {
  const mine = ++latest
  if (found(graph, current.id, reach)) return true
  const work = drawing(graph, current, reach)
  for (;;) {
    await pause()
    if (mine !== latest) return false
    const until = performance.now() + breath
    do {
      const step = work.next()
      if (step.done) {
        keep(graph, { id: current.id, reach, sheet: step.value })
        return true
      }
    } while (performance.now() < until)
  }
}
