import type { Graph } from './graph'

/**
 * How the archive itself writes that a place in the family is only probable. Nobody is marked by a guess of the site,
 * and a probable date or house says nothing about the family. The database reads this expression too.
 */
export const doubts = [
  '(^|\\n)СТАТУС: ЙМОВІРНО',
  'Зв.язок імовірний',
  'Що [^.]*(веде до|рідня|брат )[^.]*ймовірно',
  'ймовірно, але прямого запису немає: це',
].join('|')
export const likely = 'ймовірно'
const sides = ['parents', 'children', 'partners'] as const

/** Groups of people who are connected, the largest first. */
export function groupsOf(graph: Graph) {
  const left = new Set(graph.keys())
  const groups: Set<string>[] = []
  for (const id of left) {
    const group = new Set([id])
    for (const one of group) for (const side of sides) graph.get(one)?.[side].forEach((next) => group.add(next))
    group.forEach((one) => left.delete(one))
    groups.push(group)
  }
  return groups.sort((a, b) => b.size - a.size)
}
/** Marks those whose tie to the family is written down as probable, and those who have none to the rest at all. */
export function weigh(graph: Graph, written: Iterable<string>) {
  for (const id of written) {
    const node = graph.get(id)
    if (node) node.tie = 'likely'
  }
  for (const group of groupsOf(graph).slice(1))
    for (const id of group) {
      const node = graph.get(id)
      if (node) node.tie = 'loose'
    }
}
