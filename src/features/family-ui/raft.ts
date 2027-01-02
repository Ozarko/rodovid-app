import type { Mesh, OrthographicCamera, Scene, WebGLRenderer } from 'three'
import { berth, dot } from './berth'
import type { Flow } from './flow'
import { level } from './scene'

interface Gl {
  renderer: WebGLRenderer | null | undefined
  scene: Scene
  camera: OrthographicCamera
  mesh: Mesh
}
/** What a drawing shows: everything, only what stands still on the screen, or only what belongs to the page. */
const parts = { all: 0, still: 1, page: 2 }
/** How much of the page is drawn above and below the screen, and how much of that is left when it is drawn again. */
const spare = 0.4
const left = 0.6

/**
 * Under a finger the browser moves the page by itself, and threads that are drawn anew for every step come too late.
 * So on a phone a resting page carries its threads: the canvas lies on the page, a little taller than the screen.
 * The far tree and the thread under the menu do not move with the page. They are left behind it as a picture.
 */
export class Raft {
  /** Where the canvas begins on the page. Undefined while it stands on the screen. */
  top: number | undefined
  private readonly part = { value: parts.all }
  private w = 0
  private h = 0
  tall = 0
  margin = 0
  page = 0
  /** This page does not scroll, so nobody asks again until it changes. */
  private refused = false
  private readonly picture = document.createElement('canvas')
  private readonly finger = matchMedia('(pointer: coarse)')
  constructor(
    private readonly host: HTMLElement,
    private readonly gl: Gl,
    private readonly flow: Flow,
  ) {
    flow.mesh.material.uniforms.part = this.part
    this.picture.ariaHidden = 'true'
    this.picture.className = 'left-behind'
    this.picture.hidden = true
    host.before(this.picture)
  }
  private readonly render = (part: number) => {
    const { renderer, scene, camera, mesh } = this.gl
    this.part.value = part
    if (part === parts.page) mesh.visible = false
    renderer?.render(scene, camera)
  }
  private readonly wanted = () => berth(level(), this)
  /** The threads rest, so from now on the page carries them. */
  float(w: number, h: number) {
    const { renderer } = this.gl
    if (this.top !== undefined || this.refused || !renderer || !this.finger.matches) return
    const margin = dot(h * spare)
    const page = document.body.offsetHeight
    this.refused = page <= h
    if (this.refused) return
    Object.assign(this, { w, h, margin, page, tall: Math.min(page, h + margin * 2) })
    this.leaveBehind(renderer)
    renderer.setSize(w, this.tall, false)
    this.place(this.wanted())
  }
  private leaveBehind({ domElement }: WebGLRenderer) {
    this.flow.uniforms.scroll.value = level()
    this.render(parts.still)
    this.picture.width = domElement.width
    this.picture.height = domElement.height
    this.picture.style.height = `${String(this.h)}px`
    this.picture.getContext('2d')?.drawImage(domElement, 0, 0)
    this.picture.hidden = false
  }
  private place(top: number) {
    this.top = top
    Object.assign(this.host.style, { position: 'absolute', top: `${String(top)}px`, bottom: 'auto', height: `${String(this.tall)}px` })
    this.draw(performance.now())
  }
  /** The canvas is moved only when the page is about to run out of it. Answers whether the page carries the threads. */
  drift() {
    if (this.top === undefined) return false
    const top = this.wanted()
    if (Math.abs(top - this.top) > this.margin * (1 - left)) this.place(top)
    return true
  }
  draw(now: number) {
    if (this.top === undefined) return false
    const { x, y, z } = this.flow.uniforms.lens.value
    const eye = { left: x, top: y, scale: z }
    this.flow.draw(now, { ...eye, w: this.w, h: this.tall, scroll: this.top }, eye)
    this.render(parts.page)
    return true
  }
  /** The canvas stands on the screen again, before the threads set off or the page is measured anew. */
  release() {
    this.refused = false
    if (this.top === undefined) return
    this.top = undefined
    Object.assign(this.host.style, { position: '', top: '', bottom: '', height: '' })
    this.picture.hidden = true
    const { scroll, size } = this.flow.uniforms
    this.part.value = parts.all
    scroll.value = level()
    size.value.set(this.w, this.h)
    this.gl.renderer?.setSize(this.w, this.h, false)
  }
  dispose() {
    this.release()
    this.picture.remove()
  }
}
