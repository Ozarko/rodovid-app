import type { Mesh, OrthographicCamera } from 'three'
import { narrow, type Eye } from './lens'

/** The far tree follows the camera more slowly, which gives the family depth. */
export function far({ x, y }: Eye, home: Eye): Eye {
  return { x: 450 + (x - 428) * 0.6, y: 300 + (y - 244) * 0.7, scale: home.scale * 2.1 }
}
/** Shows the tree through its own eye while the camera looks through another. */
export function recede(mesh: Mesh, eye: Eye, camera: Eye) {
  const size = eye.scale / camera.scale
  mesh.scale.set(size, size, 1)
  mesh.position.set(camera.x - eye.x * size, camera.y - eye.y * size, 0)
}
/** The part of the world seen through an eye. */
export function windowOf({ x, y, scale }: Eye, w: number, h: number) {
  return { left: x - w / (2 * scale), top: y - h / (2 * scale), scale }
}
export function look(
  camera: OrthographicCamera,
  { left, top, scale }: ReturnType<typeof windowOf>,
  w: number,
  h: number,
) {
  Object.assign(camera, { left, right: left + w / scale, top, bottom: top + h / scale })
  camera.updateProjectionMatrix()
}
interface Nest {
  shown: boolean
  away: number | undefined
  eye: Eye
  w: number
  h: number
}
/** On a phone the tree is small, so the swallow is drawn larger to be seen at all. */
export function seat(svg: SVGSVGElement, w: number) {
  const place = narrow(w) ? 'translate(428 242) scale(1.55)' : 'translate(428 248)'
  svg.querySelector('[data-scene]')?.setAttribute('transform', place)
}
/** Puts the nest where the first screen has it. Tells whether it can be seen at all. */
export function nestIn(svg: SVGSVGElement, { shown, away, eye, w, h }: Nest) {
  svg.style.visibility = shown ? 'visible' : 'hidden'
  if (!shown) return false
  svg.setAttribute('viewBox', viewBox(eye, w, h))
  svg.dataset.flying = String(away !== undefined)
  return true
}
export function viewBox(eye: Eye, w: number, h: number) {
  const { left, top, scale } = windowOf(eye, w, h)
  return [left, top, w / scale, h / scale].join(' ')
}
/** Without WebGL the painted tree is only a hint behind a page, and in the family it is gone. */
export function veil(mode: string, drawn: boolean) {
  if (drawn || mode === 'canopy') return '1'
  return mode === 'tree' ? '0' : '.07'
}
