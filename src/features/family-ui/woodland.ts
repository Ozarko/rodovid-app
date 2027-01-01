import { flight } from './Swallow'
import { paint } from './still'
import { afterPaint, destination, keepUp, level, listen, watchPage, type View, type controller } from './scene'
import { crownCords, discard, refit, setup } from './branches'
import { Flow, type Sight } from './flow'
import type { Cord } from './yarn'
import { cordsFor, moveOf, sameHeart } from './cords'
import { menuEdge, textEdge } from './limbs'
import { between, target, type Eye, type Lens } from './lens'
import { far, look, nestIn, recede, seat, veil, windowOf } from './depth'
import { Beam, Embers } from './light'
import { Passage } from './passage'
import { Takeoff } from './takeoff'
import { framed, Opening, strandsFor } from './opening'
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
  readonly flow = new Flow()
  readonly host
  readonly opening
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly svg: SVGSVGElement,
    readonly finished: (v: boolean | null) => void,
  ) {
    this.host = canvas.parentElement ?? canvas
    this.opening = new Opening(canvas)
    this.gl = setup(canvas, this.flow.mesh)
    this.pose = flight(svg)
  }
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  view: View = { path: '/', authorized: false, evidence: false }
  mode: ReturnType<typeof destination> = destination(this.view)
  visible = false
  lost = false
  paused = false
  frame = 0
  last = 0
  w = 0
  h = 0
  home: Lens = { x: 450, y: 394, scale: 1, ink: 1 }
  current = this.home
  /** The page changed during a flight, so the threads look again after it. */
  late = false
  crown: Cord[] = []
  /** Right edge of the text: the tree stands beyond it. */
  clear = 0
  /** Where the first tree is seen from. It is the camera itself everywhere but in the family. */
  eye: Eye = this.home
  readonly way = new Passage(this.home)
  drawn = 0
  readonly takeoff = new Takeoff()
  still = () => this.motion.matches || !this.gl.renderer || this.lost
  instant = () => this.still() || this.paused
  readonly beam = new Beam(this.flow, this.instant)
  readonly embers = new Embers(this.flow)
  draw = (now = performance.now()) => {
    if (!this.w || !this.h) return
    const { way, flow } = this
    const goal = target(this.view, { w: this.w, h: this.h, clear: this.clear }, this.home)
    const { t, f } = way.progress(now, this.instant())
    this.current = { ...between(way.begin, goal, f), ink: this.current.ink }
    const seen = windowOf(this.current, this.w, this.h)
    look(this.gl.camera, seen, this.w, this.h)
    const lens = { ...windowOf(way.lens(goal, f), this.w, this.h), w: this.w, h: this.h, scroll: level() }
    flow.uniforms.clock.value = this.gl.clock.value
    this.beam.draw(now)
    if (!this.instant()) this.embers.draw(this.gl.clock.value, { ...lens, ...seen })
    flow.draw(this.instant() ? Infinity : now, lens, way.pending() ? lens : windowOf(goal, this.w, this.h))
    this.current.ink = way.ink(goal, f, this.mode === 'canopy' && flow.mesh.visible)
    this.gl.material.uniforms.density = { value: this.current.ink }
    this.arrange(f, lens, goal)
    const camera = [this.current.x, this.current.y, seen.scale].map((n) => n.toFixed(3)).join(',')
    Object.assign(this.canvas.dataset, { progress: this.gl.progress.value.toFixed(3), camera, moving: String(t < 1) })
    if (!this.lost) this.gl.renderer?.render(this.gl.scene, this.gl.camera)
  }
  /** Places everything that lives between two pages: the forest, the threads and the nest. */
  arrange(f: number, { w, h }: Sight, goal: Lens) {
    const away = this.takeoff.seconds((this.drawn = performance.now()))
    this.eye = this.way.eye(goal, this.mode === 'tree' ? far(goal, this.home) : goal, f)
    recede(this.gl.mesh, this.eye, this.current)
    this.gl.mesh.visible = this.current.ink > 0.002
    const canopy = this.mode === 'canopy'
    const shown = this.way.nest(f, canopy)
    // The swallow and its nest never grow: they are seen as on the first screen, whatever the camera does.
    const eye = canopy && !this.way.reshaping ? this.current : this.home
    if (nestIn(this.svg, { shown: canopy || (away !== undefined && shown > 0), away, eye, w, h }))
      this.pose(this.gl.clock.value, away, shown)
    if (canopy) delete this.svg.dataset.away
  }
  resize = () => {
    this.w = this.canvas.clientWidth
    this.h = this.canvas.clientHeight
    if (!this.w || !this.h) return
    this.home = framed(this.host, this.w, this.h)
    const { left, top, scale } = windowOf(this.home, this.w, this.h)
    const strands = strandsFor(this.home, this.w, this.h)
    this.crown = crownCords(strands)
    seat(this.svg, this.w)
    const dpr = Math.min(2, devicePixelRatio, 3000 / Math.max(this.w, this.h))
    if (this.gl.renderer && !this.lost) {
      refit(this.gl, strands, { w: this.w, h: this.h, dpr, scale })
      this.host.style.backgroundImage = ''
    } else {
      paint(this.host, strands, { left, top, scale, w: this.w * dpr, h: this.h * dpr, dpr })
    }
    this.draw()
  }
  /** The words of the first screen came or changed, so the tree steps aside. */
  reframe = () => {
    const home = this.mode === 'canopy' && this.w && framed(this.host, this.w, this.h)
    if (!home || String(Object.values(home)) === String(Object.values(this.home))) return
    this.home = home
    this.way.glide(performance.now(), { lens: this.current, eye: this.eye })
    this.draw()
  }
  sync = () => {
    cancelAnimationFrame(this.frame)
    this.last = performance.now()
    if (this.visible && !document.hidden && !this.still() && !this.paused) this.frame = requestAnimationFrame(this.tick)
  }
  dirty = false
  /** The crown and the family keep swaying. The tree beside a text stands still. */
  resting = () => !this.dirty && this.gl.clock.value >= 6 && this.mode !== 'canopy' && this.mode !== 'tree'
  tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const moving = now - this.way.start <= this.way.span || this.flow.moving(now)
    if (this.late && !moving) this.settle()
    if (!moving && this.resting()) return
    this.dirty = false
    this.gl.clock.value += (this.opening.pace(this.gl.clock.value) * this.takeoff.pace() * Math.min(100, Math.max(0, now - this.last))) / 1000
    this.takeoff.watch(this.gl.clock.value, now)
    this.opening.watch(this.gl.clock.value)
    this.last = now
    if (this.gl.progress.value < 1 && this.gl.clock.value >= 2.7) this.finished(true)
    this.gl.progress.value = Math.min(1, this.gl.clock.value / 2.7)
    // The map has already drawn this frame.
    if (performance.now() - this.drawn > 5) this.draw(now)
  }
  toggle = () => {
    this.gl.progress.value = this.gl.progress.value === 1 ? 0 : 1
    this.gl.clock.value = this.gl.progress.value * 6
    this.finished(this.gl.progress.value === 1)
    this.draw()
    this.sync()
  }
  /** The way into the tree opens once the swallow is in the air. */
  depart = ({ detail }: CustomEvent<() => void>) => {
    if (this.instant()) detail()
    else this.takeoff.ask(detail)
  }
  pause = () => {
    this.paused = !this.paused
    this.opening.tell()
    this.sync()
  }
  /** Threads follow the signs in the same frame while the map moves. */
  refresh = () => {
    if (!this.visible || document.hidden) return
    if (this.paused || this.still() || this.mode === 'tree') this.draw()
    else this.dirty = true
  }
  change = (next: View) => {
    const previous = this.mode
    this.mode = destination(next)
    const reset = this.view.authorized && !next.authorized
    if (this.mode !== previous) {
      this.way.open(performance.now(), { lens: this.current, eye: this.eye }, { was: previous, is: this.mode })
      this.flow.pin()
      if (previous === 'canopy') this.takeoff.leave(this.way.start)
      else this.takeoff.land()
      if (this.mode !== 'canopy') {
        this.gl.progress.value = 1
        this.gl.clock.value = Math.max(6, this.gl.clock.value)
        this.finished(this.still() ? null : true)
      }
    }
    if (reset) this.clearPrivate()
    this.rebuild(next)
  }
  /** Names go at once. Bare lines may still turn into the first tree, which then replaces them. */
  clearPrivate() {
    this.beam.network = undefined
    if (this.instant() || document.hidden) this.flow.clear()
    this.gl.renderer?.renderLists.dispose()
    this.gl.renderer?.clear()
  }
  rebuild(next: View) {
    this.view.anchor?.removeEventListener('lens', this.refresh)
    this.view = next
    this.view.anchor?.addEventListener('lens', this.refresh)
    this.canvas.dataset.scene = this.mode
    this.host.style.opacity = veil(this.mode, !!this.gl.renderer && !this.lost)
    this.soon(this.thread)
    this.draw()
  }
  /** Between two choices the map lets go of one family and takes the next. The threads just wait. */
  idle = () => this.mode === 'tree' && !this.view.network && !this.way.pending()
  /** The page may report the same family again while the threads are already on their way to it. */
  converging = (now: number) =>
    this.way.reshaping && this.flow.moving(now) && (this.mode === 'canopy' || sameHeart(this.view.network, this.beam.network))
  /** Sends the threads to the open page once it is ready to be drawn. */
  thread = () => {
    if (!this.w || this.idle()) return
    const now = performance.now()
    this.clear = textEdge()
    this.flow.uniforms.eaves.value = menuEdge()
    const { cords, ready } = cordsFor(this.mode, this.view, { crown: this.crown, width: this.w })
    const { way, flow } = this
    if (way.waits(now, ready)) return
    const flowing = way.pending()
    this.late = !flowing && this.converging(now)
    if (this.late) return
    if (flowing) this.setOff(now)
    // When nothing is in the air, the first tree draws itself.
    flow.landing = this.mode === 'canopy'
    if (flow.landing && !flow.mesh.visible) flow.hold(cords)
    else this.send(cords, now, flowing)
  }
  setOff(now: number) {
    if (this.way.reshaping && this.mode !== 'canopy' && !this.flow.mesh.visible) this.flow.hold(this.crown)
    this.way.depart(now, { lens: this.current, eye: this.eye }, this.mode === 'canopy')
  }
  send(cords: Cord[], now: number, flowing: boolean) {
    const { shift, time } = moveOf(this.view.network, this.beam.network)
    this.flow.head(windowOf(target(this.view, { w: this.w, h: this.h, clear: this.clear }, this.home), this.w, this.h))
    const span = this.instant() ? 0 : flowing ? this.way.span : time
    this.flow.to(cords, { now: flowing ? this.way.start : now, flowing, passing: flowing && this.way.passing, span, shift })
    this.beam.follow(this.view.network, now + span)
  }
  /** The page changed under the threads: data arrived, a font loaded, the window was resized. */
  settle = () => {
    this.reframe()
    this.late = false
    if (this.mode === 'canopy' || !this.w) return
    if (this.way.pending()) this.thread()
    else if (this.flow.moving(performance.now())) this.late = true
    else if (!this.flow.follow(cordsFor(this.mode, this.view, { crown: this.crown, width: this.w }).cords, performance.now()))
      this.thread()
    if (this.visible) this.draw()
  }
  soon = afterPaint(this.settle, () => this.mode !== 'canopy' && this.way.standing() && !this.instant())
  again = () => { this.soon(this.settle) }
  preference = () => {
    this.gl.progress.value = 1
    this.gl.clock.value = 6
    this.finished(this.still() ? null : true)
    this.draw()
    this.sync()
  }
  hold = (lost: boolean) => {
    this.canvas.dataset.lost = String(lost)
    this.lost = lost
    this.change(this.view)
    this.resize()
    this.preference()
  }
  context = (event: Event) => {
    event.preventDefault()
    this.hold(event.type === 'webglcontextlost')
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
    const stop = new AbortController()
    const { pause, toggle, refresh, preference, sync, depart, flow } = this
    listen(this.canvas, { webglcontextlost: this.context, webglcontextrestored: this.context }, stop.signal)
    listen(this.canvas, { 'pause-weave': pause, weave: toggle, depart }, stop.signal)
    listen(this.motion, { change: preference }, stop.signal)
    listen(document, { visibilitychange: sync }, stop.signal)
    listen(window, keepUp(flow.uniforms.scroll, this.draw, refresh), stop.signal)
    const page = watchPage(this.again)
    listen(this.canvas, { reframe: this.opening.again(this.reframe) }, stop.signal)
    if (!this.still() && this.mode === 'canopy') this.toggle()
    else this.opening.tell()
    return () => {
      disconnect()
      stop.abort()
      cancelAnimationFrame(this.frame)
      for (const watch of [size, page, observer]) watch.disconnect()
      this.view.anchor?.removeEventListener('lens', this.refresh)
      this.flow.dispose()
      discard(this.gl)
    }
  }
}
