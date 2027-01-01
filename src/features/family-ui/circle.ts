import type { Graph, Node } from './graph'

/** Up to this many people the whole branch stays on one cloth. */
export const roomy = 30
const generations = 3
/** Elders are shown up to the oldest known, unless the line grows beyond what one cloth can hold. */
const elders = 160

function climb(graph: Graph, ids: Iterable<string>, side: 'parents' | 'children', steps: number) {
  const found = new Set(ids)
  let edge = [...found]
  for (let i = 0; i < steps && edge.length; i++) {
    edge = [...new Set(edge.flatMap((id) => [...(graph.get(id)?.[side] ?? [])]))].filter((id) => !found.has(id))
    edge.forEach((id) => found.add(id))
  }
  return found
}
function branch(graph: Graph, id: string) {
  const found = new Set([id])
  for (const next of found) {
    const node = graph.get(next)
    if (node) for (const kin of [node.parents, node.partners, node.children]) kin.forEach((other) => found.add(other))
  }
  return found
}
function lineOf(graph: Graph, id: string) {
  let line = climb(graph, [id], 'parents', 1)
  for (;;) {
    const next = climb(graph, line, 'parents', 1)
    if (next.size === line.size || next.size > elders) return line
    line = next
  }
}
function closest(graph: Graph, current: Node, down: number) {
  const siblings = [...current.parents].flatMap((id) => [...(graph.get(id)?.children ?? [])])
  const circle = climb(graph, [current.id], 'children', down)
  siblings.forEach((id) => circle.add(id))
  // Partners of the chosen person, of brothers and sisters, and of descendants.
  for (const id of [...circle]) graph.get(id)?.partners.forEach((other) => circle.add(other))
  return circle
}
/** The part of a large family worth seeing around one person: all their elders, and the young close to them. */
export function circleOf(graph: Graph, current: Node): Graph {
  const all = branch(graph, current.id)
  if (all.size <= roomy) return graph
  let circle = closest(graph, current, generations)
  for (let down = generations - 1; down > 0 && circle.size > roomy; down--) circle = closest(graph, current, down)
  lineOf(graph, current.id).forEach((id) => circle.add(id))
  return within(graph, circle)
}
/** Everyone who shares an elder with this person, and those they married. */
export function clanOf(graph: Graph, current: Node): Graph {
  const blood = climb(graph, climb(graph, [current.id], 'parents', Infinity), 'children', Infinity)
  const clan = new Set(blood)
  for (const id of blood) graph.get(id)?.partners.forEach((other) => clan.add(other))
  return within(graph, clan)
}
function within(graph: Graph, circle: Set<string>): Graph {
  const only = (ids: Set<string>) => new Set([...ids].filter((id) => circle.has(id)))
  return new Map(
    [...circle].flatMap((id): [string, Node][] => {
      const node = graph.get(id)
      if (!node) return []
      const { parents, partners, children } = node
      return [[id, { ...node, parents: only(parents), partners: only(partners), children: only(children) }]]
    }),
  )
}
/** Close relatives of a person who are not on this cloth. */
export function hiddenKin(graph: Graph, cloth: Graph, id: string) {
  const node = graph.get(id)
  if (!node || graph === cloth) return 0
  return [...node.parents, ...node.partners, ...node.children].filter((other) => !cloth.has(other)).length
}
