import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three'
import { slid, tie } from './braid.ts'
import { ahead, join, match } from './graft.ts'
import { alike, clamp, come, ease, flying, inSight, middle, ownTime, reach, remains, resting } from './instant.ts'
import { passing as beats, tying } from './pace.ts'
import { rowsOf, weave } from './sew.ts'
import type { Aim, Sight, Trip } from './gaze.ts'
import { trail } from './trail.ts'
import { arriving, following, fragmentShader, parting, sliding, vertexShader } from './wind.ts'
import {
  along,
  fixed,
  isFurled,
  number,
  page,
  spot,
  world,
  type Cord,
  type Pair,
  type Spot,
} from './yarn.ts'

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
    clock: { value: 0 },
    pulse: { value: dark },
    /** Threads that glow on their own: which one, how far the light has climbed, and how strongly. */
    embers: { value: Array.from({ length: 4 }, () => new Vector3(-1, 0, 0)) },
    apart: { value: 0 },
    beats: { value: new Vector4() },
    gait: { value: new Vector4() },
    /** How far the ring has come with its portrait. Below zero it keeps the time of the others. */
    heart: { value: -1 },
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
  /** Where a point of a cord is on the screen. */
  place = ([x, y]: Spot, space: number, eye: Vector3): Spot => {
    if (space === world) return [(x - eye.x) * eye.z, (y - eye.y) * eye.z]
    return [x, space === page ? y - this.uniforms.scroll.value : y]
  }
  /** On the way to another page the old cords and the new ones are seen by two cameras that stand still. */
  apart = () => this.uniforms.morph.value < 1 && (this.passing || this.uniforms.stagger.value > 0)
  /** The page goes away and its scrolling with it, but its threads stay on the screen where they are. */
  pin() {
    const caught = this.apart()
    if (!caught && !this.pairs.some(({ to }) => to.space === page)) return
    const cords = this.seen().map((cord): Cord => {
      if (cord.space !== page) return caught ? this.pinned(cord) : cord
      return { ...cord, points: cord.points.map((point) => this.place(point, page, this.uniforms.lens.value)), space: fixed }
    })
    this.start = -Infinity
    this.uniforms.morph.value = 1
    // What is already out of sight does not come back from there.
    const { x, y } = this.uniforms.size.value
    this.sewn(cords.filter((cord) => !caught || inSight(cord, x, y)).map((to) => ({ from: to, to })))
  }
  /** The ring keeps to its portrait, whatever delays the page. */
  carry() {
    const { morph, heart, lens, aim } = this.uniforms
    const ring = this.pairs.find(({ order }) => order === ahead)
    if (!this.passing || !ring || morph.value >= 1) return
    const face = flying()
    heart.value = face
      ? come(
          [face.left + face.width / 2, face.top + face.height / 2],
          this.place(middle(ring.from), ring.from.space, lens.value),
          this.place(middle(ring.to), ring.to.space, aim.value),
        )
      : ease(clamp((morph.value - beats.from) / (beats.till - beats.from)))
  }
  passing = false
  /** Threads that only grow where they lie may be laid anew at any moment. */
  joining = false
  gait = sliding
  /** The cords as they are seen right now, even in the middle of a flight. */
  seen(): Cord[] {
    const { morph, stagger, aim, heart, beats: times } = this.uniforms
    if (morph.value >= 1) return this.pairs.filter(({ to }) => to.points.length).map(({ to }) => to)
    const cords = this.pairs.map((pair, i) => {
      const { from, to, order = i / Math.max(1, this.pairs.length - 1), braid } = pair
      const t = ownTime(morph.value, order, stagger.value)
      const m = order === ahead && heart.value >= 0 ? heart.value : ease(t)
      if (resting(pair)) {
        const part = remains(pair, t, times.value.toArray())
        return this.apart() && from.width <= 0 ? this.pinned(part, aim.value) : part
      }
      if (!braid) return this.mixed(from, to, m)
      const last = to.space === world ? to.width * aim.value.z : to.width
      return slid(pair, reach(braid, t, this.gait), m, [this.pinned(from).width, last])
    })
    // A twig that is hidden now must not come out again.
    return cords.filter(({ width }) => width)
  }
  /** A cord on its way from one place to another. */
  mixed(from: Cord, to: Cord, m: number): Cord {
    const { lens, aim } = this.uniforms
    // World cords that share one view can be mixed as they are.
    const same = from.space === to.space && (from.space !== world || lens.value.equals(aim.value))
    const count = Math.max(2, from.points.length, to.points.length)
    const points = Array.from({ length: count }, (_, step) => {
      const f = step / (count - 1)
      const [a, b] = [along<Spot>(from.points, f, spot), along<Spot>(to.points, f, spot)]
      return same ? spot(a, b, m) : spot(this.place(a, from.space, lens.value), this.place(b, to.space, aim.value), m)
    })
    const thick = (cord: Cord, zoom: number) => cord.width * (!same && cord.space === world ? zoom : 1)
    const width = number(thick(from, lens.value.z), thick(to, aim.value.z), m)
    return { ...to, points, space: same ? to.space : fixed, width }
  }
  /** The page moved its parts and the same cords go with them at once, or they would trail behind the words. */
  follow(cords: Cord[], now: number) {
    const wanted = new Map(cords.map((cord) => [cord.key, cord]))
    const last = new Map(this.pairs.filter(({ to }) => !isFurled(to)).map(({ to }) => [to.key, to]))
    if (last.size !== wanted.size || ![...last.keys()].every((key) => wanted.has(key))) return false
    if (![...last.values()].every((cord) => alike(cord, wanted.get(cord.key)))) this.to(cords, { now, span: 0, flowing: false })
    return true
  }
  /** What the page moved goes with it. On a page that only reads, new threads may also join in at once. */
  adopt(cords: Cord[], now: number, reads: boolean) {
    const followed = this.follow(cords, now)
    if (!followed && reads) this.join(cords, now)
    return followed || reads
  }
  /** The open page has more or fewer parts now. Nothing travels, or the lines would arrive after the words. */
  join(cords: Cord[], now: number) {
    const pairs = join(this.seen(), cords)
    this.joining = pairs.some(({ from, to }) => from !== to)
    this.start = now
    this.span = this.joining ? 420 : 0
    this.passing = false
    this.uniforms.morph.value = this.joining ? 0 : 1
    this.uniforms.stagger.value = 0
    this.time(arriving)
    this.sewn(pairs)
  }
  /** Remembers cords that something else draws, so that the next flight can start from them. */
  hold(cords: Cord[]) {
    this.pairs = cords.map((to) => ({ from: to, to }))
    this.start = -Infinity
    this.uniforms.morph.value = 1
    this.mesh.visible = false
  }
  /** The ring sets off from the place on the screen where its portrait does, whatever the camera does meanwhile. */
  pinned(cord: Cord, { x, y, z } = this.uniforms.lens.value): Cord {
    if (cord.space !== world) return cord
    const points = cord.points.map(([px, py]): Spot => [(px - x) * z, (py - y) * z])
    return { ...cord, points, width: cord.width * z, space: fixed }
  }
  /** A ring that has been scrolled away stays there. In the tree a new one is sewn in its place. */
  passed = (before: Cord[], cords: Cord[]) => {
    const { x: w, y: h } = this.uniforms.size.value
    const gone = (cord: Cord) => {
      const [x, y] = middle(this.pinned(cord))
      return x < 0 || y < 0 || x > w || y > h
    }
    const known = before.map((cord) => (cord.heart && gone(cord) ? { ...cord, heart: undefined } : cord))
    const { before: from, after } = this.room()
    return trail(known, cords, { before: from, after, w, h }, (ring) => this.pinned(ring)).map(this.wide)
  }
  /** Threads on their way need to know where the camera will stand before it sets off. */
  head({ left, top, scale }: Aim) {
    this.uniforms.aim.value.set(left, top, scale)
  }
  /** Sends the cords to new places. `shift` keeps world cords in step with people who glide. */
  to(cords: Cord[], { now, span, flowing, shift, passing = false }: Trip) {
    const [dx, dy] = shift ?? [0, 0]
    /** One tree is untied and the other one tied, thread after thread. */
    const flock = flowing && !passing
    const before = this.seen().map((cord) => {
      if (cord.space !== world) return cord
      return dx || dy ? { ...cord, points: cord.points.map(([x, y]): Spot => [x + dx, y + dy]) } : cord
    })
    this.start = now
    this.span = span
    this.joining = false
    this.passing = passing
    this.uniforms.morph.value = span ? 0 : 1
    const [times, ways] = passing ? [beats, this.passed] : flock ? [tying, this.tied] : [parting, match]
    this.time(times)
    this.sewn(span ? ways(before, cords) : cords.map((to) => ({ from: to, to })))
    // Threads that travel leave one after another.
    this.uniforms.stagger.value = this.pairs.some(({ braid }) => braid) ? this.gait.stagger : 0
  }
  /** Sets when threads leave and arrive on this flight. */
  time({ out, in: into, fall, bud }: typeof parting) {
    const { gait, heart, beats: times } = this.uniforms
    this.gait = this.passing ? following : sliding
    gait.value.set(this.gait.from, this.gait.head, this.gait.tail, this.gait.till)
    times.value.set(out, into, fall, bud)
    heart.value = -1
  }
  /** Both trees are laid out on the screen, and every thread gets its way from one into the other. */
  tied = (before: Cord[], cords: Cord[]) => tie(before, cords, this.room()).map(this.wide)
  room() {
    const { lens, aim, size } = this.uniforms
    const seen = (eye: Vector3) => (cord: Cord) => cord.points.map((point) => this.place(point, cord.space, eye))
    return { before: seen(lens.value), after: seen(aim.value), size: Math.min(size.value.x, size.value.y) }
  }
  // The way of a thread is laid on the screen, so its first width is taken there too.
  wide = (pair: Pair): Pair => {
    const { from, braid } = pair
    return braid ? { ...pair, from: { ...from, width: this.pinned({ ...from, points: [] }).width, space: fixed } } : pair
  }
  /** From the screen back to where a cord of the new page lives. */
  unplace = ([x, y]: Spot, space: number): Spot => {
    const { aim, scroll } = this.uniforms
    if (space === world) return [x / aim.value.z + aim.value.x, y / aim.value.z + aim.value.y]
    return [x, space === page ? y + scroll.value : y]
  }
  sewn(pairs: Pair[]) {
    this.pairs = pairs
    this.mesh.geometry.dispose()
    this.mesh.geometry = weave(pairs, this.unplace)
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
    for (const pair of this.pairs) {
      const { to } = pair
      const count = rowsOf(pair)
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
  draw(now: number, sight: Sight, aim: Aim) {
    const { morph, lens, size, scroll } = this.uniforms
    const before = morph.value
    morph.value = this.span ? clamp((now - this.start) / this.span) : 1
    // Bundled and furled cords are dropped once everything has arrived.
    if (before < 1 && morph.value === 1) this.settle()
    lens.value.set(sight.left, sight.top, sight.scale)
    this.head(aim)
    size.value.set(sight.w, sight.h)
    scroll.value = sight.scroll
    this.carry()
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
