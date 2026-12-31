export interface Person {
  id: string
  display_name: string
}
interface Member {
  family_id: string
  person_id: string
  role: string
}
export interface Node extends Person {
  parents: Set<string>
  children: Set<string>
  partners: Set<string>
  families: Set<string>
}
export type Graph = Map<string, Node>

function reaches(graph: Graph, start: string, target: string) {
  const seen = new Set([start])
  for (const id of seen) {
    if (id === target) return true
    graph.get(id)?.parents.forEach((p) => seen.add(p))
  }
  return false
}

function connect(graph: Graph, adults: Set<Node>, children: Set<Node>) {
  for (const parent of adults) {
    for (const other of adults) {
      if (parent !== other) parent.partners.add(other.id)
    }
    for (const child of children) {
      if (reaches(graph, parent.id, child.id)) throw new Error('Cyclic ancestry')
      parent.children.add(child.id)
      child.parents.add(parent.id)
    }
  }
}

export function graphOf(people: Person[], members: Member[]) {
  const graph: Graph = new Map()
  for (const p of people) {
    if (graph.has(p.id)) throw new Error('Duplicate person')
    graph.set(p.id, { ...p, parents: new Set(), children: new Set(), partners: new Set(), families: new Set() })
  }
  const groups = new Map<string, { adults: Set<Node>; children: Set<Node> }>()
  for (const m of members) {
    const p = graph.get(m.person_id)
    if (!p || !['husband', 'wife', 'child'].includes(m.role)) throw new Error('Invalid relation')
    const group = groups.get(m.family_id) ?? { adults: new Set<Node>(), children: new Set<Node>() }
    p.families.add(m.family_id)
    if (m.role === 'child') group.children.add(p)
    else group.adults.add(p)
    groups.set(m.family_id, group)
  }
  groups.forEach((g) => {
    connect(graph, g.adults, g.children)
  })
  return graph
}

export function focus(graph: Graph, id: string | null) {
  return id === null ? undefined : graph.get(id)
}
export function dateText(date: string | null) {
  return date ?? 'Дата невідома'
}

export async function pages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + 499)
    if (error || !data) throw new Error('Read failed')
    if (!data.length) return rows
    rows.push(...data)
  }
}
