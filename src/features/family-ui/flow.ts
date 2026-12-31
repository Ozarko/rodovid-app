import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector2, Vector3 } from 'three'

import { match } from './graft.ts'
import { bent } from './sway.ts'
import { fragmentShader, spread, vertexShader } from './wind.ts'
import {
  along,
  fixed,
  isFurled,
  number,
  page,
  spot,
  step,
  still,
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
  ease(clamp((t - order * spread * stagger) / (1 - spread * stagger)))

const none: Spot = [0, 0]
/** A seed that tells the shader that this end is only a point on a bough. */
const budding: Spot = [-1, 0]
const layout = { source: 3, goal: 3, lead: 4, dyeA: 3, dyeB: 3, cord: 4, armsA: 4, armsB: 4, seeds: 4 }
type Name = keyof typeof layout
const tints = new Map<string, Color>()
function tint(color: string) {
  const known = tints.get(color) ?? new Color(color)
  tints.set(color, known)
  return known
}
type Cloth = Record<Name, Float32Array>
interface Rows {
  start: number
  count: number
}
/** A cord has two edges, so every point is written twice. */
function put(into: Float32Array, at: number, values: readonly number[], step: number) {
  for (let i = 0; i < values.length; i++) into[at + i] = into[at + step + i] = values[i] ?? 0
}
/** One end of a flight: where a cord lies, how it moves in the air and how it is dyed. */
function lay(cloth: Cloth, cord: Cord, { start, count }: Rows, end: 0 | 1) {
  const { points, shade, space } = cord
  const [spots, dyes] = end ? [cloth.goal, cloth.dyeB] : [cloth.source, cloth.dyeA]
  const { r, g, b } = tint(cord.color)
  for (let i = 0; i < count; i++) {
    const at = (start + i * 2) * 3
    const [x, y] = step<Spot>(points, i, count, spot)
    const light = shade ? step(shade, i, count, number) : 1
    put(spots, at, [x, y, space], 3)
    put(dyes, at, [r * light, g * light, b * light], 3)
  }
}
/** Only twigs, leaves and buds have anything to write here. The rest stays still. */
function hang(cloth: Cloth, { sway, bud }: Cord, { start, count }: Rows, end: 0 | 1) {
  if (!bud && !sway) return
  const into = end ? cloth.armsB : cloth.armsA
  const arms: readonly (readonly number[])[] = Array.from(
    { length: count },
    (_, i) => bud ?? step(sway?.arms ?? [still], i, count, bent),
  )
  const seeds = bud ? budding : (sway?.seeds ?? none)
  arms.forEach((arm, i) => {
    const at = (start + i * 2) * 4
    put(into, at, arm, 4)
    put(cloth.seeds, at + end * 2, seeds, 4)
  })
}
/** Which way a cord runs at each of its points. */
function lead(cloth: Cloth, { start, count }: Rows, end: 0 | 1) {
  const spots = end ? cloth.goal : cloth.source
  const at = (i: number) => (start + Math.min(count - 1, Math.max(0, i)) * 2) * 3
  for (let i = 0; i < count; i++) {
    const [a, b] = [at(i - 1), at(i + 1)]
    const dx = (spots[b] ?? 0) - (spots[a] ?? 0)
    const dy = (spots[b + 1] ?? 0) - (spots[a + 1] ?? 0)
    const length = Math.hypot(dx, dy)
    if (length > 1e-6) put(cloth.lead, (start + i * 2) * 4 + end * 2, [dx / length, dy / length], 4)
  }
}
/** Writes one cord into the shared buffers and returns the next free row. */
function sew(cloth: Cloth, { from, to }: Pair, order: number, start: number) {
  const rows = { start, count: Math.max(2, from.points.length, to.points.length) }
  const next = start + rows.count * 2
  for (const end of [0, 1] as const) {
    const cord = end ? to : from
    lay(cloth, cord, rows, end)
    hang(cloth, cord, rows, end)
    lead(cloth, rows, end)
  }
  for (let at = start * 4; at < next * 4; at += 8) {
    put(cloth.cord, at, [-1, from.width, to.width, order], 4)
    cloth.cord[at + 4] = 1
    borrow(cloth.lead, at)
  }
  return next
}
/** A furled end has no direction, so it borrows the one of the other end. */
function borrow(way: Float32Array, at: number) {
  if (!way[at] && !way[at + 1]) put(way, at, [way[at + 2] ?? 0, way[at + 3] ?? 0], 4)
  else if (!way[at + 2] && !way[at + 3]) put(way, at + 2, [way[at] ?? 0, way[at + 1] ?? 0], 4)
}
function weave(pairs: Pair[]) {
  const rows = pairs.reduce((sum, { from, to }) => sum + 2 * Math.max(2, from.points.length, to.points.length), 0)
  const cloth = Object.fromEntries(
    Object.entries(layout).map(([name, size]) => [name, new Float32Array(rows * size)]),
  ) as Cloth
  const index: number[] = []
  let row = 0
  pairs.forEach((pair, i) => {
    const next = sew(cloth, pair, pair.order ?? i / Math.max(1, pairs.length - 1), row)
    for (let n = row + 2; n < next; n += 2) index.push(n - 2, n - 1, n, n, n - 1, n + 1)
    row = next
  })
  const geometry = new BufferGeometry()
  for (const [name, size] of Object.entries(layout))
    geometry.setAttribute(name, new BufferAttribute(cloth[name as Name], size))
  geometry.setIndex(index)
  return geometry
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
  /** Sends the cords to new places. `shift` keeps world cords in step with people who glide. */
  to(cords: Cord[], { now, span, flowing, shift }: { now: number; span: number; flowing: boolean; shift?: Spot }) {
    const [dx, dy] = shift ?? [0, 0]
    const before = this.seen().map((cord) =>
      cord.space === world && (dx || dy)
        ? { ...cord, points: cord.points.map(([x, y]): Spot => [x + dx, y + dy]) }
        : cord,
    )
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
      const [first, last] = way.get(to.key.split('|')[0] ?? '') ?? [never, never]
      for (let i = 0; i < count * 2; i++, row++) {
        run[row] = (i >> 1) / (count - 1)
        glow[row] = first + (last - first) * (run[row] ?? 0)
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
