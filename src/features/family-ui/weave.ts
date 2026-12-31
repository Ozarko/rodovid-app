import { CatmullRomCurve3, Vector3 } from 'three'

type Knot = [number, number, number?]
export interface Strand {
  points: Vector3[]
  color: string
  size: number
  start: number
  end: number
  flex: [number, number]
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
    flex: [number, number] = [0, 0],
  ) {
    const path = new CatmullRomCurve3(knots.map(([x, y, z]) => new Vector3(x, y, z)))
    const points = path.getPoints(steps)
    strands.push({ points, color, size, start, end, flex })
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
    [Math.max(0, 3 - depth) ** 2 / 16, Math.max(0, 4 - depth) ** 2 / 16],
  )
  if (depth) {
    twig(tool, [u, v, angle * 0.91 - 0.22, length * (0.56 + random() * 0.31)], [depth - 1, time + 0.045, warm])
    twig(tool, [u, v, angle * 0.88 + 0.58, length * (0.46 + random() * 0.36)], [depth - 1, time + 0.045, random() < 0.42])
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
      [1, 1],
    )
  }
}
export function weave(left: number, right: number, bottom: number) {
  const tool = loom()
  const { random, thread, dye, strands } = tool
  arms.forEach((arm, i) => {
    const side = i < 4 ? -1 : 1
    for (let j = 0; j < 8; j++) {
      const offset = (j - 3.5) * 2.9
      const phase = (i * Math.PI) / 4
      const color = dye(warmArm(i, random))
      const start = random() * 0.14
      const root = j % 3 === 0 ? -side : side
      const edge = root < 0 ? left : right
      const lane = (i % 4) * 41 + j * 3
      const foot = roots([root, edge, bottom, lane], [j, phase, offset], random)
      const fork = arm.map(([x, y], k): Knot => [
        x + offset * (1 - k * 0.21) + random() * 5,
        y + offset * 0.67 + random() * 7,
      ])
      const line = thread([...foot, ...fork], [color, 1 + random() * 1.55, start, 0.76 + start, 132])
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
        )
      }
    }
  })
  return strands
}
function warmArm(i: number, random: () => number) {
  return i % 3 === 1 || random() < 0.27
}
function roots(
  [root, edge, bottom, lane]: [number, number, number, number],
  [j, phase, offset]: [number, number, number],
  random: () => number,
): Knot[] {
  if (j >= 6)
    return [
      [450 + root * (lane * 1.6 - 60), bottom],
      [450 + root * (lane * 0.7 - 45), 680 + (bottom - 680) * 0.44],
      [450 + root * (lane * 0.46 - 33), 682 + offset, 12],
      [445 + offset + root * 16, 627, -10],
      [450 + offset + root * 24, 588],
      [450 + offset + 34 * Math.sin(phase), 552, 24 * Math.cos(phase)],
      [449 + offset + 30 * Math.sin(phase + 2), 496, 24 * Math.cos(phase + 2)],
    ]
  return [
    [edge, 590 + lane + random() * Math.max(180, bottom - 650)],
    [450 + root * 345, 660 + lane * 0.8 + Math.max(0, bottom - 900) * 0.18 + Math.sin(phase) * 35],
    [450 + root * 205, 686 + offset + 40 * Math.sin(phase * 2 + root * 0.6), 12 * Math.cos(phase * 2)],
    [450 + root * 112, 624 + offset - 31 * Math.sin(phase * 2), -12 * Math.cos(phase * 2)],
    [450 + root * 56, 600 + offset * 0.6],
    [450 + offset + 34 * Math.sin(phase), 552, 24 * Math.cos(phase)],
    [449 + offset + 30 * Math.sin(phase + 2), 496, 24 * Math.cos(phase + 2)],
  ]
}
