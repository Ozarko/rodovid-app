import { broodsOf, household, nameOf } from './broods.ts'
import type { Network, Point } from './layout'
import { beside, many, radius } from './layout.ts'
import { avenue, faraway, foot, lash, lashed, limb, slack, wound } from './lash.ts'
import { bezier, chance, dye, wander, type Spot, type Thread } from './strand.ts'
import { swayOf, type Hinge } from './sway.ts'
import type { Perch } from './yarn.ts'

// The family grows the way the tree of the first screen does: strands leave both parents,
// plait into one bough, part towards the children and end in twigs. Elders are the roots.
const together = ([a, b]: Point[]) =>
  !!a && !!b && a.p.partners.has(b.p.id) && Math.abs(a.x - b.x) < beside * 2 && Math.abs(a.y - b.y) < 60

/** The ring of a person, where threads that come to them go on. */
const nestOf = ({ x, y }: Point, random: () => number) => ({ x, y, ring: radius + 4 + random() * 2.5 })
/** Room that belongs to a face and a name, where no twig may grow. */
function taken(points: Point[]) {
  const rooms = points.map((point) => ({ ...point, r: radius, wide: point.generation || point.x ? 84 : 150 }))
  return ([x, y]: Spot) =>
    rooms.some((room) => {
      const dx = Math.abs(x - room.x)
      const dy = y - room.y
      return (
        Math.hypot(dx, dy) < room.r + 8 || (dx < room.wide && dy < 0 && dy > -room.r - (room.wide > 100 ? 118 : 58) - (room.p.tie ? 18 : 0))
      )
    })
}
interface Shoot {
  key: string
  at: Spot
  angle: number
  length: number
  depth: number
  /** The place on the bough the whole twig swings around. */
  hinge: Hinge
  lit: boolean
  perch: Perch
}

class Grove {
  readonly threads: Thread[] = []
  readonly busy: (spot: Spot) => boolean
  readonly full: number
  readonly depth: number
  readonly large: boolean
  /** Everybody at once. Only the boughs close to the chosen person are thick and have twigs. */
  readonly vast: boolean
  /** A family that has only a few people yet. Its crown is made of twigs, so the tree is a tree from the start. */
  readonly young: boolean
  readonly chosen: Point | undefined
  readonly eldest: number
  constructor(points: Point[]) {
    this.busy = taken(points)
    this.chosen = points[0]
    this.eldest = Math.min(...points.map(({ generation }) => generation))
    this.full = points.length > 16 ? 4 : 6
    this.large = points.length > 34
    this.vast = points.length > many
    this.young = points.length < 9
    this.depth = this.young ? 3 : 2
  }
  /** In a large family distant boughs are thinner and barer, so that it stays light to draw. */
  distant = ({ generation }: Point) => this.large && Math.abs(generation) > 2
  bare = (point: Point) => this.vast && !point.near
  strands = (point: Point) => (this.bare(point) ? 2 : this.distant(point) ? 3 : this.full)
  lit = (...people: (Point | undefined)[]) => !!this.chosen && people.includes(this.chosen)

  bough(child: Point, parents: Point[], order: number, brood: number) {
    const joint = together(parents)
    const middle = parents.reduce((sum, { x }) => sum + x, 0) / parents.length
    const random = chance(child.p.id)
    const lean = (random() - 0.5) * 70
    const lit = this.lit(child, ...parents)
    // Partners share one fork, and it opens above both of their names.
    const above = (parent: Point) => parent.y - radius - (parent === this.chosen ? 104 : 56)
    const fork = Math.min(...parents.map(above))
    parents.forEach((parent, side) => {
      let twine: Spot[] = []
      const way = Math.sign((joint ? middle : child.x) - parent.x) || (random() < 0.5 ? -1 : 1)
      const stem = joint ? middle : parent.x + (way * beside) / 2
      const neck = joint ? fork : above(parent)
      const { at: [footX, footY], grow } = this.reach([stem, neck], child)
      for (let i = 0; i < this.strands(child); i++) {
        const start: Spot = [parent.x + way * (radius + slack * 0.7), parent.y + (random() - 0.5) * radius * 0.7]
        const end: Spot = [footX + (random() - 0.5) * 16, footY]
        const path = [
          ...bezier([start, [stem - way * 14, start[1]], [stem, parent.y - radius * 0.4], [stem, neck]], 12),
          ...grow([stem, neck], end, lean).slice(1),
        ]
        const amplitude = 4 + Math.min(9, brood * 1.7) + random() * 3
        const plait = { amplitude, phase: random() * 6.3 + order, turns: 0.7 + random() * 0.9 }
        const turned = i % 2 ? 1 : -1
        const points = lash(lashed(wander(path, plait), nestOf(parent, random), turned, random), nestOf(child, random), turned, random)
        if (!i) twine = points.slice(wound + 12)
        this.threads.push({
          key: `${child.p.id}<${parent.p.id}|${String(i)}`,
          points,
          color: dye((i + side + order) % 2 === 0, random),
          width: 0.85 + random() * 0.85,
          lit,
        })
      }
      if (!this.bare(child)) this.sprout(child, { line: twine, lit, side, name: `${child.p.id}<${parent.p.id}|0` })
    })
  }
  /** Where a bough comes to a child, and its way there. In a wide family a long one runs between the rows. */
  reach(from: Spot, child: Point): { at: Spot; grow: typeof limb } {
    const far = radius + slack
    if (!this.vast || Math.abs(child.x - from[0]) < faraway) return { at: foot(from, child, far), grow: limb }
    return { at: [child.x, child.y + far], grow: avenue }
  }
  /** Where along a bough the twigs leave it. */
  steps(side: number) {
    if (this.young) return side ? [7, 13, 18] : [9, 15, 20]
    return side ? [14] : [8, 17]
  }
  shoot(side: number, random: () => number) {
    if (this.young) return { way: side ? 1 : -1, length: 62 + random() * 44 }
    return { way: random() < 0.5 ? -1 : 1, length: 26 + random() * 26 }
  }
  sprout(
    child: Point,
    bough: { line: Spot[]; lit: boolean; side: number; name: string },
  ) {
    const { line, lit, side, name } = bough
    const random = chance(child.p.id + 'twig' + String(side))
    for (const step of this.steps(side)) {
      const at = line[step]
      const next = line[step + 1]
      if (!at || !next) continue
      const along = Math.atan2(next[0] - at[0], at[1] - next[1])
      const { way, length } = this.shoot(side, random)
      const turn = way * (0.5 + random() * 0.6)
      const key = `${child.p.id}~${String(side)}${String(step)}`
      this.twig(
        {
          key,
          at,
          angle: along + turn,
          length,
          depth: this.distant(child) ? 1 : this.depth,
          hinge: { pivot: at, reach: length * 2, seed: chance(key)() },
          lit,
          perch: { bough: name, at: (wound + 12 + step) / (2 * wound + 34), shoot: key, fork: 't' },
        },
        random,
      )
    }
  }
  twig({ key, at, angle, length, depth, hinge, lit, perch }: Shoot, random: () => number) {
    const [x, y] = at
    const end: Spot = [x + Math.sin(angle) * length, y - Math.cos(angle) * length]
    const bend = (random() - 0.5) * length * 0.3
    const middle: Spot = [(x + end[0]) / 2 + bend * Math.cos(angle), (y + end[1]) / 2 + bend * Math.sin(angle)]
    if (this.busy(end) || this.busy(middle)) return
    const color = dye(random() < 0.55, random)
    const points = bezier([at, middle, middle, end], 5)
    this.threads.push({ key, points, color, width: 0.75 + depth * 0.2, sway: swayOf(points, hinge), lit, perch })
    const fork = (name: string) => ({
      at: end,
      depth: depth - 1,
      hinge,
      lit,
      perch: { ...perch, fork: perch.fork + name },
    })
    if (depth) {
      this.twig({ ...fork('a'), key: key + 'a', angle: angle - 0.32, length: length * (0.6 + random() * 0.3) }, random)
      this.twig({ ...fork('b'), key: key + 'b', angle: angle + 0.52, length: length * (0.5 + random() * 0.35) }, random)
    } else if (random() < 0.8) this.leaf(fork('l'), [key + 'l', color, angle], 4.5 + random() * 3.5)
  }
  leaf(
    { at: [x, y], hinge, lit, perch }: Pick<Shoot, 'at' | 'hinge' | 'lit' | 'perch'>,
    [key, color, angle]: [string, string, number],
    r: number,
  ) {
    const dx = Math.sin(angle) * r
    const dy = -Math.cos(angle) * r
    const points: Spot[] = [
      [x, y],
      [x + dx - dy * 0.46, y + dy + dx * 0.46],
      [x + 2.2 * dx, y + 2.2 * dy],
      [x + dx + dy * 0.46, y + dy - dx * 0.46],
      [x, y],
    ]
    this.threads.push({ key, points, color, width: r * 0.5, sway: swayOf(points, hinge, [x, y]), lit, perch })
  }
  /** Partners whose children are not on this cloth still hold one branch. */
  tie([a, b]: [Point, Point]) {
    const [left, right] = a.x < b.x ? [a, b] : [b, a]
    const random = chance(left.p.id + right.p.id)
    for (let i = 0; i < this.strands(a) + 1; i++) {
      const from: Spot = [left.x + radius + slack * 0.7, left.y + (random() - 0.5) * 22]
      const to: Spot = [right.x - radius - slack * 0.7, right.y + (random() - 0.5) * 22]
      const sag = 14 + random() * 16
      const path = bezier([from, [from[0] + 24, from[1] + sag], [to[0] - 24, to[1] + sag], to], 16)
      const strand = wander(path, { amplitude: 6, phase: random() * 6.3, turns: 0.8 })
      const turned = i % 2 ? 1 : -1
      this.threads.push({
        key: `${[left.p.id, right.p.id].sort().join('=')}|${String(i)}`,
        points: lash(lashed(strand, nestOf(left, random), turned, random), nestOf(right, random), turned, random),
        color: dye(i % 2 === 0, random),
        width: 0.85 + random() * 0.8,
        lit: this.lit(a, b),
      })
    }
  }
  /** The family stands on its eldest. Where a line is not known further, it ends in short roots of its own. */
  root(point: Point, grown = 1) {
    const random = chance(point.p.id + 'root')
    for (let i = 0; i < (this.bare(point) ? 2 : this.strands(point) + 5 * grown); i++) {
      const side = i % 2 ? 1 : -1
      const reach = (140 + random() * 620) * grown
      const fall = (150 + random() * 190) * grown
      const start: Spot = [point.x + side * random() * 14, point.y + radius + slack]
      const end: Spot = [start[0] + side * reach, start[1] + fall]
      const path = bezier([start, [start[0], start[1] + fall * 0.8], [start[0] + side * reach * 0.3, end[1]], end], 26)
      this.threads.push({
        key: `${point.p.id}_${String(i)}`,
        root: true,
        points: lashed(wander(path, { amplitude: 12, phase: random() * 6.3, turns: 1.6 }), nestOf(point, random), side, random),
        color: dye(random() < 0.5, random),
        width: 0.75 + random() * 0.75,
        lit: this.lit(point),
      })
    }
  }
  /** Threads wound around a portrait, as around a nest. */
  nest(point: Point) {
    const random = chance(point.p.id + 'nest')
    const count = point === this.chosen ? 5 : this.bare(point) ? 1 : 2
    for (let i = 0; i < count; i++) {
      const [phase, tilt, wide] = [random() * 6.3, random() * 6.3, 1 + random()]
      const points = Array.from({ length: 41 }, (_, step): Spot => {
        const a = tilt + (step / 40) * Math.PI * 2
        const far = radius + 3 + wide * (1 + Math.sin(a * 2 + phase))
        return [point.x + Math.cos(a) * far, point.y + Math.sin(a) * far]
      })
      const color = dye(i % 2 === 0, random)
      const lit = this.lit(point)
      this.threads.push({
        key: `${point.p.id}@${String(i)}`,
        points,
        color,
        width: 0.8 + random() * 0.6,
        lit,
        heart: point === this.chosen,
      })
    }
  }
  /** Fresh shoots beside a person whose own branch is still growing. */
  bud(point: Point) {
    const random = chance(point.p.id + 'bud')
    for (const side of [-1, 1])
      for (const lift of [0.25, 0.75]) {
        const at: Spot = [point.x + side * (radius + 4) * Math.cos(lift), point.y - (radius + 4) * Math.sin(lift)]
        const key = `${point.p.id}^${String(side)}${String(lift)}`
        const angle = side * (1.5 - lift + (random() - 0.5) * 0.5)
        const length = 24 + random() * 16
        this.twig(
          {
            key,
            at,
            angle,
            length,
            depth: this.distant(point) ? 1 : this.depth,
            hinge: { pivot: at, reach: length * 2, seed: chance(key)() },
            lit: this.lit(point),
            perch: { bough: `${point.p.id}@0`, at: 0, shoot: key, fork: 't' },
          },
          random,
        )
      }
  }
}
export function boughs({ points, links }: Pick<Network, 'points' | 'links'>) {
  const grove = new Grove(points)
  const families = household(links)
  const broods = broodsOf(families)
  const elders = new Set([...families.values()].flat())
  points.forEach((point) => {
    if (point.generation === grove.eldest) grove.root(point)
    else if (elders.has(point) && !families.has(point)) grove.root(point, 0.34)
  })
  for (const { source, target, partner } of links)
    if (partner && !broods.has(nameOf([source, target]))) grove.tie([source, target])
  for (const [child, parents] of families) {
    const brood = broods.get(nameOf(parents)) ?? []
    parents.sort((a, b) => a.x - b.x)
    grove.bough(child, parents, brood.indexOf(child), brood.length)
  }
  for (const point of points) {
    grove.nest(point)
    if (!elders.has(point) && !grove.bare(point)) grove.bud(point)
  }
  return grove.threads
}
