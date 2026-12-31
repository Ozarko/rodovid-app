import { BufferGeometry, Mesh } from 'three'
import { flight } from './Swallow'
import { weave, type Strand } from './weave'
import { destination, type View, type controller } from './scene'
import { setup, ribbons, pathsFor } from './branches'
import { target, type Lens } from './lens'
export function grow(
  canvas: HTMLCanvasElement,
  svg: SVGSVGElement,
  control: ReturnType<typeof controller>,
  finished: (v: boolean | null) => void,
) {
  return new Woodland(canvas, svg, finished).listen(control)
}
class Woodland {
  readonly gl
  readonly pose
  readonly layer
  readonly networkMesh
  readonly host
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly svg: SVGSVGElement,
    readonly finished: (v: boolean | null) => void,
  ) {
    this.host = canvas.parentElement ?? canvas
    this.gl = setup(canvas)
    this.pose = flight(svg)
    this.layer = this.gl.material.clone()
    this.layer.uniforms.progress = { value: 1 }
    this.networkMesh = new Mesh(new BufferGeometry(), this.layer)
    this.networkMesh.renderOrder = 1
    this.gl.scene.add(this.networkMesh)
  }
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  view: View = { path: '/', authorized: false, evidence: false }
  mode = destination(this.view)
  visible = false
  lost = false
  paused = false
  frame = 0
  last = 0
  w = 0
  h = 0
  home: Lens = { x: 450, y: 394, scale: 1, ink: 1 }
  current = this.home
  begin = this.home
  start = -Infinity
  still = () => this.motion.matches || !this.gl.renderer || this.lost
  instant = () => this.still() || this.paused || this.mode === 'desk'
  opacity = () => ((!this.gl.renderer || this.lost) && this.mode !== 'canopy' ? '.07' : '1')
  draw = (now = performance.now()) => {
    if (!this.w || !this.h) return
    const goal = target(this.view, this.w, this.h, this.home)
    const t = this.instant() ? 1 : Math.min(1, Math.max(0, (now - this.start) / 720))
    const f = t * t * (3 - 2 * t)
    const mix = (a: number, b: number) => a + (b - a) * f
    const { x, y, scale, ink } = (this.current = {
      x: mix(this.begin.x, goal.x),
      y: mix(this.begin.y, goal.y),
      scale: Math.exp(mix(Math.log(this.begin.scale), Math.log(goal.scale))),
      ink: mix(this.begin.ink, goal.ink),
    })
    const left = x - this.w / (2 * scale),
      top = y - this.h / (2 * scale)
    Object.assign(this.gl.camera, { left, right: left + this.w / scale, top, bottom: top + this.h / scale })
    this.gl.camera.updateProjectionMatrix()
    this.gl.material.uniforms.density = { value: ink }
    this.layer.uniforms.density = { value: this.mode === 'tree' ? 0.24 : 0.12 }
    this.svg.style.visibility = this.mode === 'canopy' ? 'visible' : 'hidden'
    if (this.mode === 'canopy') {
      this.svg.setAttribute('viewBox', [left, top, this.w / scale, this.h / scale].join(' '))
      this.pose(this.gl.clock.value)
    }
    this.canvas.dataset.progress = this.gl.progress.value.toFixed(3)
    this.canvas.dataset.camera = [x, y, scale].map((n) => n.toFixed(3)).join(',')
    this.canvas.dataset.moving = String(t < 1)
    if (!this.lost) this.gl.renderer?.render(this.gl.scene, this.gl.camera)
  }
  resize = () => {
    this.w = this.canvas.clientWidth
    this.h = this.canvas.clientHeight
    if (!this.w || !this.h) return
    const scale = Math.min(this.w / (this.w <= 780 ? 1180 : 1780), this.h / 894)
    const left = 450 - (this.w * (this.w <= 780 ? 0.5 : 0.66)) / scale,
      top = this.w <= 780 ? -92 : 394 - (this.h * 0.5) / scale
    this.home = { x: left + this.w / (2 * scale), y: top + this.h / (2 * scale), scale, ink: 1 }
    const strands = weave(left - 30, left + this.w / scale + 30, top + this.h / scale + 40)
    this.svg
      .querySelector('[data-scene]')
      ?.setAttribute('transform', this.w <= 780 ? 'translate(428 244) scale(1.23)' : 'translate(428 248)')
    const dpr = Math.min(2, devicePixelRatio, 3000 / Math.max(this.w, this.h))
    if (this.gl.renderer && !this.lost) {
      this.gl.renderer.setPixelRatio(dpr)
      this.gl.renderer.setSize(this.w, this.h, false)
      this.gl.mesh.geometry.dispose()
      this.gl.mesh.geometry = ribbons(strands, scale)
      this.host.style.backgroundImage = ''
    } else {
      this.fallback(strands, { left, top, scale, dpr })
    }
    this.draw()
  }
  fallback(strands: Strand[], { left, top, scale, dpr }: Record<'left' | 'top' | 'scale' | 'dpr', number>) {
    const fallback = document.createElement('canvas')
    fallback.width = this.w * dpr
    fallback.height = this.h * dpr
    const ctx = fallback.getContext('2d')
    if (ctx) {
      ctx.scale(scale * dpr, scale * dpr)
      ctx.translate(-left, -top)
      for (const { points, color, size } of strands) {
        ctx.strokeStyle = color
        ctx.lineWidth = Math.max(0.83 / scale, size)
        ctx.beginPath()
        for (const p of points) ctx.lineTo(p.x, p.y)
        ctx.stroke()
      }
      this.host.style.backgroundImage = 'url(' + fallback.toDataURL() + ')'
    }
  }
  sync = () => {
    cancelAnimationFrame(this.frame)
    this.last = performance.now()
    if (this.visible && !document.hidden && !this.still() && !this.paused) this.frame = requestAnimationFrame(this.tick)
  }
  dirty = false
  tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    if (!this.dirty && this.gl.clock.value >= 6 && now - this.start > 720 && now - this.last < 32) return
    this.dirty = false
    this.gl.clock.value += Math.max(0, now - this.last) / 1000
    this.last = now
    if (this.gl.progress.value < 1 && this.gl.clock.value >= 2.7) this.finished(true)
    this.gl.progress.value = Math.min(1, this.gl.clock.value / 2.7)
    this.draw(now)
  }
  toggle = () => {
    this.gl.progress.value = this.gl.progress.value === 1 ? 0 : 1
    this.gl.clock.value = this.gl.progress.value * 6
    this.finished(this.gl.progress.value === 1)
    this.draw()
    this.sync()
  }
  pause = () => {
    this.paused = !this.paused
    this.sync()
  }
  refresh = () => {
    if (!this.visible || document.hidden) return
    if (this.paused || this.still()) this.draw()
    else this.dirty = true
  }
  change = (next: View) => {
    const previous = this.mode
    this.mode = destination(next)
    const reset = this.view.authorized && !next.authorized
    if (this.mode !== previous) {
      this.begin = {
        ...this.current,
        ink: this.mode === 'canopy' ? this.current.ink : Math.min(0.12, this.current.ink),
      }
      this.start = performance.now()
      if (this.mode !== 'canopy') {
        this.gl.progress.value = 1
        this.gl.clock.value = Math.max(6, this.gl.clock.value)
        this.finished(this.still() ? null : true)
      }
    }
    if (reset) this.clearPrivate()
    this.rebuild(next)
  }
  clearPrivate() {
    this.gl.renderer?.renderLists.dispose()
    this.gl.renderer?.clear()
    this.begin = { x: 428, y: 244, scale: 3, ink: 0.04 }
    this.current = this.begin
  }
  rebuild(next: View) {
    this.view.anchor?.removeEventListener('lens', this.refresh)
    this.view = next
    this.view.anchor?.addEventListener('lens', this.refresh)
    this.networkMesh.geometry.dispose()
    const paths = pathsFor(this.view)
    this.networkMesh.visible = paths.length > 0
    this.networkMesh.geometry = ribbons(paths, 6)
    this.canvas.dataset.scene = this.mode
    this.canvas.dataset.branches = String(paths.length)
    this.host.style.opacity = this.opacity()
    this.draw()
  }
  preference = () => {
    this.gl.progress.value = 1
    this.gl.clock.value = 6
    this.finished(this.still() ? null : true)
    this.draw()
    this.sync()
  }
  loss = (e: Event) => {
    e.preventDefault()
    this.canvas.dataset.lost = 'true'
    this.lost = true
    this.change(this.view)
    this.resize()
    this.preference()
  }
  restore = () => {
    this.canvas.dataset.lost = 'false'
    this.lost = false
    this.change(this.view)
    this.resize()
    this.preference()
  }
  listen(control: ReturnType<typeof controller>) {
    const disconnect = control.connect(this.change)
    const observer = new IntersectionObserver(([entry]) => {
      this.visible = !!entry?.isIntersecting
      this.sync()
    })
    const size = new ResizeObserver(this.resize)
    size.observe(this.canvas)
    observer.observe(this.canvas)
    this.canvas.addEventListener('webglcontextlost', this.loss)
    this.canvas.addEventListener('webglcontextrestored', this.restore)
    this.canvas.addEventListener('pause-weave', this.pause)
    this.canvas.addEventListener('weave', this.toggle)
    this.motion.addEventListener('change', this.preference)
    document.addEventListener('visibilitychange', this.sync)
    window.addEventListener('scroll', this.refresh, { passive: true })
    if (!this.still() && this.mode === 'canopy') this.toggle()
    return () => {
      disconnect()
      cancelAnimationFrame(this.frame)
      size.disconnect()
      observer.disconnect()
      this.view.anchor?.removeEventListener('lens', this.refresh)
      window.removeEventListener('scroll', this.refresh)
      this.motion.removeEventListener('change', this.preference)
      document.removeEventListener('visibilitychange', this.sync)
      this.canvas.removeEventListener('weave', this.toggle)
      this.canvas.removeEventListener('pause-weave', this.pause)
      this.canvas.removeEventListener('webglcontextlost', this.loss)
      this.canvas.removeEventListener('webglcontextrestored', this.restore)
      this.networkMesh.geometry.dispose()
      this.layer.dispose()
      this.gl.mesh.geometry.dispose()
      this.gl.material.dispose()
      this.gl.renderer?.dispose()
    }
  }
}
