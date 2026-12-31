import type { Network, Point } from './layout'

/** The parents of every child. */
export function household(links: Network['links']) {
  const families = new Map<Point, Point[]>()
  for (const { source, target, partner } of links)
    if (!partner) families.set(source, [...(families.get(source) ?? []), target])
  return families
}
/** The same couple always has the same name. */
export const nameOf = (parents: Point[]) =>
  parents
    .map(({ p }) => p.id)
    .sort()
    .join('=')

/** Children of the same parents, from left to right. */
export function broodsOf(families: Map<Point, Point[]>) {
  const broods = new Map<string, Point[]>()
  for (const [child, parents] of families) {
    const name = nameOf(parents)
    broods.set(
      name,
      [...(broods.get(name) ?? []), child].sort((a, b) => a.x - b.x),
    )
  }
  return broods
}
