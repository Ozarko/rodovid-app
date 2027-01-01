export interface Person {
  id: string
  display_name: string
  /** M or F, if anybody wrote it down. */
  sex?: string | null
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
  /** Families this person is a parent or a partner in, and the place in them. */
  founded: Map<string, 'husband' | 'wife'>
  /** How sure the place in the family is, when it is not proven: probable, or not connected to the others. */
  tie?: 'likely' | 'loose'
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
    graph.set(p.id, {
      ...p,
      parents: new Set(),
      children: new Set(),
      partners: new Set(),
      families: new Set(),
      founded: new Map(),
    })
  }
  const groups = new Map<string, { adults: Set<Node>; children: Set<Node> }>()
  for (const m of members) {
    const p = graph.get(m.person_id)
    if (!p || !['husband', 'wife', 'child'].includes(m.role)) throw new Error('Invalid relation')
    const group = groups.get(m.family_id) ?? {
      adults: new Set<Node>(),
      children: new Set<Node>(),
    }
    p.families.add(m.family_id)
    if (m.role === 'child') group.children.add(p)
    else {
      group.adults.add(p)
      p.founded.set(m.family_id, m.role === 'wife' ? 'wife' : 'husband')
    }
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

/** How many rows are asked for at once. */
const page = 500
export async function pages<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await read(rows.length, rows.length + page - 1)
    if (error || !data) throw new Error('Read failed', { cause: error })
    rows.push(...data)
    // A server may be set to give less at once than was asked, and it stops at a round number.
    // Any other short answer is the end, so there is no need to ask whether more follows.
    if (!data.length || data.length % 10 !== 0) return rows
  }
}

/** The best connected person: a sensible place to open a tree nobody chose yet. */
export function heart(graph: Graph) {
  const degree = (node: Node) => node.parents.size + node.partners.size + node.children.size
  return [...graph.values()].sort((a, b) => degree(b) - degree(a) || (a.id < b.id ? -1 : 1))[0]
}
/** Tells namesakes apart by their closest family. */
export function kinHint(graph: Graph, person: Node) {
  const groups = [
    ['Батьки', person.parents],
    ['Подружжя', person.partners],
    ['Діти', person.children],
  ] as const
  const found = groups.find(([, members]) => members.size)
  if (!found) return 'Без записаних зв’язків'
  const names = [...found[1]].map((id) => graph.get(id)?.display_name ?? '')
  return `${found[0]}: ${names.join(', ')}`
}
