import { kinCords, unit } from './branches'
import { flightTime } from './pace'
import type { Cord } from './yarn'
import { menuEdge, pageCords, railCords, textEdge } from './limbs'
import type { destination, Network, View } from './scene'
import type { Flow } from './flow'
import type { Passage } from './passage'

type Mode = ReturnType<typeof destination>
/** What the threads draw on this page, and whether the page is ready to be drawn. */
export function cordsFor(scene: Pick<Scene, 'mode' | 'view' | 'flow'> & { crown: Cord[]; w: number; clear: number }) {
  const { mode, crown, w: width } = scene
  const { network } = scene.view
  // The words may have moved since, and the tree keeps clear of them.
  scene.clear = textEdge()
  scene.flow.uniforms.eaves.value = menuEdge()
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
const sameHeart = (a: Network | undefined, b: Network | undefined) => a?.points[0]?.p.id === b?.points[0]?.p.id
/** Pages with words. There the threads only frame the text. */
export const reads = (mode: Mode) => mode !== 'canopy' && mode !== 'tree'
interface Scene {
  mode: Mode
  view: View
  way: Passage
  flow: Flow
  beam: { network?: Network | undefined }
}
/** The page may report itself again while the threads are already on their way to it. */
export function underway({ mode, view, way, flow, beam }: Scene, now: number) {
  if (!flow.moving(now)) return false
  if (reads(mode)) return !flow.joining
  return way.reshaping && (mode === 'canopy' || sameHeart(view.network, beam.network))
}
