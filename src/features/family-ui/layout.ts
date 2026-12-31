import type { Graph, Node } from './graph'
export function layout(graph: Graph, current: Node) {
  const depths = new Map([[current.id, 0]])
  const rings: Node[][] = []
  for (const [id, depth] of depths) {
    const node = graph.get(id)
    if (!node) continue
    const ring = (rings[depth] ??= [])
    ring.push(node)
    for (const next of [...node.parents, ...node.partners, ...node.children]) {
      if (!depths.has(next)) depths.set(next, depth + 1)
    }
  }
  let radius = 0
  const points = rings.flatMap((ring, i) => {
    radius = i ? Math.max(radius + 160, ring.length * 28) : 0
    return ring.map((p, j) => {
      const angle = (j * 2 * Math.PI) / ring.length
      return { p, angle, r: radius, x: radius * Math.sin(angle), y: -radius * Math.cos(angle) }
    })
  })
  const byId = new Map(points.map((point) => [point.p.id, point]))
  const links = points.flatMap((source) =>
    [...source.p.parents, ...[...source.p.partners].filter((id) => id < source.p.id)].map((id) => ({
      source,
      target: byId.get(id) ?? source,
      partner: source.p.partners.has(id),
    })),
  )
  return { points, links, extent: radius + 96 }
}
