import { CatmullRomCurve3, Vector3 } from 'three'

import { scatter, swayOf, type Hinge, type Sway } from './sway'
import { rootlets, roots, spreading } from './roots'
import type { Perch } from './yarn'

export type Knot = [number, number, number?]
export interface Strand {
  points: Vector3[]
  color: string
  size: number
  start: number
  end: number
  sway?: Sway | undefined
  /** The strand that carries this twig, how far along it, and which fork this is. */
  perch?: Perch | undefined
}

function loom() {
  const strands: Strand[] = []
  let seed = 187
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const ink = ['#343036', '#534440', '#322f32', '#816456']
  const copper = ['#a44628', '#ca7445', '#86381e', '#d79868']
  const dye = (warm: boolean) => (warm ? copper : ink)[Math.floor(random() * 4)] ?? '#343036'
  function thread(
    knots: Knot[],
    [color, size, start, end, steps]: [string, number, number, number, number],
    hinge?: Hinge,
    { leaf, perch }: { leaf?: [number, number]; perch?: Perch } = {},
  ) {
    const path = new CatmullRomCurve3(knots.map(([x, y, z]) => new Vector3(x, y, z)))
    const points = path.getPoints(steps)
    const sway = hinge && swayOf(points.map(({ x, y }) => [x, y] as const), hinge, leaf)
    strands.push({ points, color, size, start, end, sway, perch })
    return points
  }

  return { random, dye, thread, strands }
}
// Each row traces a different run of the shuttle, from the foot to a fork.
const arms: Knot[][] = [
  [
    [410, 505],
    [327, 466],
    [222, 459],
    [135, 419],
    [64, 423],
  ],
  [
    [420, 475],
    [352, 426],
    [318, 362],
    [222, 327],
    [178, 253],
  ],
  [
    [420, 426],
    [350, 358],
    [339, 256],
    [266, 192],
    [261, 126],
  ],
  [
    [468, 392],
    [459, 302],
    [405, 250],
    [394, 143],
    [356, 93],
  ],
  [
    [483, 396],
    [517, 337],
    [510, 230],
    [570, 153],
    [581, 71],
  ],
  [
    [493, 426],
    [597, 361],
    [635, 261],
    [725, 212],
    [748, 158],
  ],
  [
    [486, 464],
    [592, 416],
    [709, 399],
    [788, 332],
    [858, 320],
  ],
  [
    [485, 501],
    [563, 462],
    [669, 473],
    [736, 453],
    [820, 465],
  ],
]
function twig(
  tool: ReturnType<typeof loom>,
  [x, y, a, length]: [number, number, number, number],
  [depth, time, warm]: [number, number, boolean],
  { perch, hinge = { pivot: [x, y], reach: length * 2.2, seed: scatter(x, y) } }: { perch: Perch; hinge?: Hinge },
) {
  const { thread, dye, random } = tool
  const angle = a + (random() - 0.5) * 0.85
  const u = x + Math.sin(angle) * length
  const v = y - Math.cos(angle) * length
  const bend = (random() - 0.5) * length * 0.46
  const color = dye(warm)
  thread(
    [
      [x, y],
      [(x + u) / 2 + bend * Math.cos(angle), (y + v) / 2 + bend * Math.sin(angle)],
      [u, v],
    ],
    [color, 0.85 + depth * 0.45, time, time + 0.049, 5],
    hinge,
    { perch },
  )
  const fork = (name: string) => ({ perch: { ...perch, fork: perch.fork + name }, hinge })
  if (depth) {
    twig(tool, [u, v, angle * 0.91 - 0.22, length * (0.56 + random() * 0.31)], [depth - 1, time + 0.045, warm], fork('a'))
    twig(tool, [u, v, angle * 0.88 + 0.58, length * (0.46 + random() * 0.36)], [depth - 1, time + 0.045, random() < 0.42], fork('b'))
  } else if (random() < 0.54) {
    const r = 2 + random() * 4
    const dx = Math.sin(angle) * r,
      dy = -Math.cos(angle) * r
    thread(
      [
        [u, v],
        [u + dx - dy * 0.42, v + dy + dx * 0.42],
        [u + 2 * dx, v + 2 * dy],
        [u + dx + dy * 0.42, v + dy - dx * 0.42],
        [u, v],
      ],
      [color, r * 0.55, time + 0.045, time + 0.085, 4],
      hinge,
      { leaf: [u, v], perch: fork('l').perch },
    )
  }
}
/** Where a strand leaves the trunk: below it is a root, above it a bough. */
export const fork = 66
/** `spread` is how far the roots fan out under a tree that stands above the words, not beside them. */
export function weave([left, right, bottom]: [number, number, number], spread = 0) {
  const tool = loom()
  const { random, thread, dye, strands } = tool
  const under = ([i, j]: [number, number], [phase, offset]: [number, number], jitter: number) => {
    if (spread) return spreading(i * 8 + j, [phase, offset], spread)
    const side = i < 4 === (j % 3 === 0) ? 1 : -1
    const edge = side < 0 ? left : right
    return roots([side, edge, bottom, (i % 4) * 41 + j * 3], [j, phase, offset], jitter)
  }
  arms.forEach((arm, i) => {
    for (let j = 0; j < 8; j++) {
      const offset = (j - 3.5) * 2.9
      const phase = (i * Math.PI) / 4
      const color = dye(warmArm(i, random))
      const start = random() * 0.14
      const foot = under([i, j], [phase, offset], j < 6 ? random() : 0)
      const upper = arm.map(([x, y], k): Knot => [
        x + offset * (1 - k * 0.21) + random() * 5,
        y + offset * 0.67 + random() * 7,
      ])
      // One strand carries the twigs to the very end. The others let go before it, each in its own place.
      const line = thread([...foot, ...(j === 3 ? upper : loosened(upper, scatter(i * 8 + j, 5)))], [color, 1 + random() * 1.55, start, 0.76 + start, 132])
      if (spread) rootlets(line, [i, j], (knots, look, perch) => thread(knots, [color, ...look], undefined, { perch }))
      if (j !== 3) continue
      for (let k = 85; k <= 132; k += 5) {
        const p = line[k],
          prev = line[k - 1]
        if (!p || !prev) continue
        const angle = Math.atan2(p.x - prev.x, prev.y - p.y)
        twig(
          tool,
          [p.x, p.y, angle * 0.72 + (random() - 0.65) * 1.7, 38 + random() * 47],
          [k < 120 ? 4 : 3, 0.03 + (0.71 * k) / 132, random() < 0.43],
          { perch: { bough: `crown${String(i)}|${String(j)}`, at: (k - fork) / (132 - fork), shoot: `crown${String(i)}~${String(k)}`, fork: 't' } },
        )
      }
    }
  })
  return strands
}
/** A strand that ends a little earlier, somewhere between the last two knots of its bough. */
function loosened(knots: Knot[], by: number): Knot[] {
  const [before, last] = knots.slice(-2)
  if (!before || !last) return knots
  const f = 0.3 + 0.6 * by
  return [...knots.slice(0, -1), [before[0] + (last[0] - before[0]) * f, before[1] + (last[1] - before[1]) * f]]
}
function warmArm(i: number, random: () => number) {
  return i % 3 === 1 || random() < 0.27
}
