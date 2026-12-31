import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three'

import { match } from './graft.ts'
import { weave } from './sew.ts'
import { fragmentShader, parting, spread, vertexShader } from './wind.ts'
import {
  along,
  fixed,
  isFurled,
  rest,
  number,
  page,
  spot,
  world,
  type Cord,
  type Pair,
  type Spot,
} from './yarn.ts'

export interface Sight {
  left: number
  top: number
  scale: number
  w: number
  h: number
  scroll: number
}
export const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2)
const clamp = (n: number) => Math.min(1, Math.max(0, n))
/** How far one cord has travelled. Cords leave one after another when the flight is staggered. */
const travelled = (t: number, order: number, stagger: number) =>
  ease(clamp((t - Math.max(0, order) * spread * stagger) / (1 - spread * stagger)))

/** What is seen of a thread that is drawn out or in. */
function parted({ from, to }: Pair, t: number) {
  if (to.width < 0) return rest(from, 1 - ease(clamp(t / (from.sway ? parting.fall : parting.out))))
  const begin = to.sway ? parting.bud : parting.in
  return rest(to, ease(clamp((t - begin) / (1 - begin))))
}
const near = (a: Spot | undefined, b: Spot | undefined) =>
  Math.hypot((a?.[0] ?? NaN) - (b?.[0] ?? NaN), (a?.[1] ?? NaN) - (b?.[1] ?? NaN)) < 0.5
/** Whether two cords look the same, so there is nothing to redraw. */
function alike(a: Cord, b: Cord | undefined) {
  if (a.color !== b?.color || a.space !== b.space || a.points.length !== b.points.length) return false
  return a.points.every((p, i) => near(p, b.points[i]))
}

/** Cords off the family line are never reached by the light. */
const never = 1e4
const off = [never, never] as const
export const dark = -1e4
/** One set of cords for every page. It never cuts: each cord flows from where it is to where it is needed. */
export class Flow {
  readonly uniforms = {
    morph: { value: 1 },
    stagger: { value: 0 },
    scroll: { value: 0 },
    bow: { value: 0 },
    clock: { value: 0 },
    pulse: { value: dark },
    /** Threads that glow on their own: which one, how far the light has climbed, and how strongly. */
    embers: { value: Array.from({ length: 4 }, () => new Vector3(-1, 0, 0)) },
    apart: { value: 0 },
    lens: { value: new Vector3(0, 0, 1) },
    /** The view at the end of the flight: threads head straight for their people. */
    aim: { value: new Vector3(0, 0, 1) },
    size: { value: new Vector2(1, 1) },
    /** Where the menu ends. Branches are not drawn above it. */
    eaves: { value: 0 },
  }
  readonly mesh = new Mesh(
    new BufferGeometry(),
    new ShaderMaterial({
      side: DoubleSide,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
    }),
  )
  pairs: Pair[] = []
  /** The first tree draws itself, so its cords are let go when they have become it. */
  landing = false
  start = -Infinity
  span = 1
  constructor() {
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.renderOrder = 1
  }
  moving = (now: number) => this.span > 0 && now - this.start <= this.span + 50
  /** The cords as they are seen right now, even in the middle of a flight. */
  seen(): Cord[] {
    const { morph, stagger, lens, aim, scroll } = this.uniforms
    if (morph.value >= 1) return this.pairs.filter(({ to }) => to.points.length).map(({ to }) => to)
    const place = ([x, y]: Spot, space: number, eye: Vector3): Spot => {
      if (space === world) return [(x - eye.x) * eye.z, (y - eye.y) * eye.z]
      return [x, space === page ? y - scroll.value : y]
    }
    return this.pairs.map(({ from, to, order }, i) => {
      const m = travelled(morph.value, order ?? i / Math.max(1, this.pairs.length - 1), stagger.value)
      if (to.width < 0 || from.width < 0) return parted({ from, to }, morph.value)
      // World cords that share one view can be mixed as they are.
      const same = from.space === to.space && (from.space !== world || lens.value.equals(aim.value))
      const count = Math.max(2, from.points.length, to.points.length)
      const points = Array.from({ length: count }, (_, step) => {
        const f = step / (count - 1)
        const [a, b] = [along<Spot>(from.points, f, spot), along<Spot>(to.points, f, spot)]
        return same ? spot(a, b, m) : spot(place(a, from.space, lens.value), place(b, to.space, aim.value), m)
      })
      const thick = (cord: Cord, zoom: number) => cord.width * (!same && cord.space === world ? zoom : 1)
      return {
        ...to,
        points,
        space: same ? to.space : fixed,
        width: number(thick(from, lens.value.z), thick(to, aim.value.z), m),
      }
    })
  }
  /** The page moved its parts and the same cords go with them at once, or they would trail behind the words. */
  follow(cords: Cord[], now: number) {
    const wanted = new Map(cords.map((cord) => [cord.key, cord]))
    const last = new Map(this.pairs.filter(({ to }) => !isFurled(to)).map(({ to }) => [to.key, to]))
    if (last.size !== wanted.size || ![...last.keys()].every((key) => wanted.has(key))) return false
    if (![...last.values()].every((cord) => alike(cord, wanted.get(cord.key)))) this.to(cords, { now, span: 0, flowing: false })
    return true
  }
  /** Remembers cords that something else draws, so that the next flight can start from them. */
  hold(cords: Cord[]) {
    this.pairs = cords.map((to) => ({ from: to, to }))
    this.start = -Infinity
    this.uniforms.morph.value = 1
    this.mesh.visible = false
  }
  /** The ring sets off from the place on the screen where its portrait does, whatever the camera does meanwhile. */
  pinned(cord: Cord): Cord {
    const { x, y, z } = this.uniforms.lens.value
    const points = cord.points.map(([px, py]): Spot => [(px - x) * z, (py - y) * z])
    return { ...cord, points, width: cord.width * z, space: fixed }
  }
  /** Sends the cords to new places. `shift` keeps world cords in step with people who glide. */
  to(cords: Cord[], { now, span, flowing, shift }: { now: number; span: number; flowing: boolean; shift?: Spot }) {
    const [dx, dy] = shift ?? [0, 0]
    const before = this.seen().map((cord) => {
      if (cord.space !== world) return cord
      if (flowing && cord.heart) return this.pinned(cord)
      return dx || dy ? { ...cord, points: cord.points.map(([x, y]): Spot => [x + dx, y + dy]) } : cord
    })
    this.start = now
    this.span = span
    this.uniforms.stagger.value = flowing ? 1 : 0
    this.uniforms.bow.value = flowing ? 0.3 : 0
    this.uniforms.morph.value = span ? 0 : 1
    this.sewn(span ? match(before, cords, flowing) : cords.map((to) => ({ from: to, to })))
  }
  sewn(pairs: Pair[]) {
    this.pairs = pairs
    this.mesh.geometry.dispose()
    this.mesh.geometry = weave(pairs)
    this.light(this.way)
    this.mesh.visible = pairs.length > 0
  }
  way = new Map<string, readonly [number, number]>()
  /** Tells every cord which part of the family line it is, so a light can run along it. */
  light(way: Flow['way']) {
    this.way = way
    const glow = new Float32Array(this.mesh.geometry.getAttribute('cord').count)
    const run = new Float32Array(glow.length)
    let row = 0
    for (const { from, to } of this.pairs) {
      const count = Math.max(2, from.points.length, to.points.length)
      const [first, last] = way.get(to.key.split('|')[0] ?? '') ?? off
      for (let i = 0; i < count; i++, row += 2) {
        const at = i / (count - 1)
        run[row] = run[row + 1] = at
        glow[row] = glow[row + 1] = first + (last - first) * at
      }
    }
    this.mesh.geometry.setAttribute('glow', new BufferAttribute(glow, 1))
    this.mesh.geometry.setAttribute('run', new BufferAttribute(run, 1))
  }
  clear() {
    this.way = new Map()
    this.start = -Infinity
    this.uniforms.morph.value = 1
    this.sewn([])
  }
  draw(now: number, sight: Sight, aim: Pick<Sight, 'left' | 'top' | 'scale'>) {
    const { morph, lens, size, scroll } = this.uniforms
    const before = morph.value
    morph.value = this.span ? clamp((now - this.start) / this.span) : 1
    // Bundled and furled cords are dropped once everything has arrived.
    if (before < 1 && morph.value === 1) this.settle()
    lens.value.set(sight.left, sight.top, sight.scale)
    this.uniforms.aim.value.set(aim.left, aim.top, aim.scale)
    size.value.set(sight.w, sight.h)
    scroll.value = sight.scroll
  }
  settle() {
    const last = new Map<string, Cord>()
    for (const { to } of this.pairs) if (!isFurled(to)) last.set(to.key, to)
    if (this.landing) this.hold([...last.values()])
    else this.sewn([...last.values()].map((to) => ({ from: to, to })))
  }
  dispose() {
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
  }
}
