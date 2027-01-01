import { useSyncExternalStore } from 'react'
import type { Graph } from './graph'

// Each line of the family carries its own tradition. It is a look, not a claim about a person.
export type Tradition = 'opillia' | 'lemko'
/** The record whose own side of the family is sewn in the Lemko way. Everyone else is sewn in the Opillia way. */
const founder = '@I500008@'
const listeners = new Set<() => void>()
let lemko: ReadonlySet<string> = new Set()

/** Everyone who is kin to a person without the family that person has founded. */
export function sideOf(graph: Graph, id: string) {
  const start = graph.get(id)
  if (!start) return new Set<string>()
  const own = new Set([...start.partners, ...start.children])
  const side = new Set([id])
  for (const next of side) {
    const node = graph.get(next)
    const kin = node ? [...node.parents, ...node.partners, ...node.children] : []
    for (const other of kin) if (!own.has(other)) side.add(other)
  }
  return side
}
/** Learns from a family whose line everybody belongs to. */
export function learn(graph: Graph) {
  lemko = sideOf(graph, founder)
  listeners.forEach((listener) => {
    listener()
  })
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
export function useTradition(id: string): Tradition {
  return useSyncExternalStore(
    subscribe,
    () => (lemko.has(id) ? 'lemko' : 'opillia'),
    () => 'opillia',
  )
}
