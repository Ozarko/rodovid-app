import { kinCords, unit } from './branches'
import { flightTime } from './pace'
import type { Cord } from './yarn'
import { pageCords, railCords } from './limbs'
import type { destination, Network, View } from './scene'

type Mode = ReturnType<typeof destination>
/** What the threads draw on this page, and whether the page is ready to be drawn. */
export function cordsFor(
  mode: Mode,
  { network }: View,
  { crown, width }: { crown: Cord[]; width: number },
) {
  if (mode === 'canopy') return { cords: crown, ready: true }
  if (mode === 'tree') return { cords: [...(network ? kinCords(network) : []), ...railCords(width)], ready: !!network }
  const { frame, limbs } = pageCords(width)
  return { cords: [...limbs, ...frame], ready: limbs.length > 0 }
}
/** Where the newly chosen person stood on the previous cloth. The new cloth has them at its centre. */
export function moveOf(next: Network | undefined, old: Network | undefined) {
  const id = next?.points[0]?.p.id
  const { x = 0, y = 0 } = old?.points.find(({ p }) => p.id === id) ?? {}
  return { shift: [-x * unit, -y * unit] as const, time: flightTime(x, y) }
}
/** Whether both cloths are woven around the same person. */
export const sameHeart = (a: Network | undefined, b: Network | undefined) => a?.points[0]?.p.id === b?.points[0]?.p.id
