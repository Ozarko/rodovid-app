import { tie, type Seen } from './braid.ts'
import { ahead, pass, underMenu } from './graft.ts'
import { world, type Cord, type Pair } from './yarn.ts'

interface View {
  before: Seen
  after: Seen
  w: number
  h: number
}
const open = (cords: Cord[]) => cords.some(({ heart }) => heart)
const wild = (cords: Cord[]) => cords.some(({ space }) => space === world)

/**
 * Between the tree and a page the portrait leads the way. The threads of the one follow it and become the frame of the other.
 * Without a portrait to follow, the old threads are drawn in where they lie and the new ones are drawn out.
 */
export function trail(before: Cord[], after: Cord[], { w, h, ...view }: View, pinned: (ring: Cord) => Cord): Pair[] {
  const plain = pass(before, after, pinned)
  if (!open(before) || !open(after) || wild(before) === wild(after)) return plain
  const own = ({ from, to, order }: Pair) => order === ahead || underMenu(from) || underMenu(to)
  const tied = tie(before, after, { ...view, size: Math.min(w, h), trailing: { w, h } })
  const rest = tied.filter((pair) => !own(pair) && !(pair.from.heart && !pair.braid) && !(pair.to.heart && !pair.braid))
  return [...rest, ...plain.filter(own).map((pair) => ({ order: 0, ...pair }))]
}
