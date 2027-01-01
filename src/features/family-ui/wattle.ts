import { clamp, smooth } from './stance.ts'

type Spot = readonly [x: number, y: number]
export interface Strand {
  color: string
  width: number
  line: readonly Spot[]
}
const [soot, bark, rust, copper, umber] = ['#343036', '#534440', '#a44628', '#ca7445', '#816456'] as const
/** Half the width of the nest, the height of its edge and how deep it hangs. */
const [wide, edge, deep] = [40, 5, 23]
const points = 30

interface Way {
  color: string
  width: number
  /** How deep it lies on the left and on the right: 0 on the edge, 1 on the bottom, below 0 behind. */
  lies: readonly [number, number]
  /** Where it begins and ends. Beyond 0 and 1 it is a loose end that stands off the nest. */
  runs: readonly [number, number]
  lift?: number
}
function lay({ color, width, lies: [left, right], runs: [from, to], lift = 1 }: Way, index: number): Strand {
  const line = Array.from({ length: points }, (_, i): Spot => {
    const t = from + ((to - from) * i) / (points - 1)
    const inside = clamp(t)
    const depth = left + (right - left) * smooth(inside)
    const angle = Math.PI * inside
    const round = Math.sin(angle)
    const out = t - inside
    const wave = 0.7 * Math.sin(index * 2.1 + t * 11) * round
    const hang = depth < 0 ? 6 * depth * round : (5.5 + deep * depth) * round ** 0.82
    const x = -wide * Math.cos(angle) * (1 - 0.2 * Math.max(0, depth) ** 2 * round) + out * 95
    return [x, edge + hang + wave - lift * (Math.abs(out) * 34 + out * out * 420)]
  })
  return { color, width, line }
}
const behind: Way[] = [
  { color: umber, width: 1.3, lies: [-1, -0.8], runs: [0, 1] },
  { color: copper, width: 1, lies: [-0.6, -1.1], runs: [0.02, 1.07] },
  { color: soot, width: 1.1, lies: [-1.15, -0.7], runs: [-0.05, 0.96] },
]
const before: Way[] = [
  { color: bark, width: 1.5, lies: [0.95, 0.9], runs: [0.14, 0.88] },
  { color: soot, width: 1.3, lies: [0.7, 1], runs: [0.06, 0.93] },
  { color: rust, width: 1.5, lies: [1, 0.66], runs: [0.1, 1] },
  { color: umber, width: 1.2, lies: [0.34, 0.98], runs: [0, 0.9] },
  { color: copper, width: 1.3, lies: [0.92, 0.3], runs: [0.04, 1.05] },
  { color: bark, width: 1.4, lies: [0.36, 0.74], runs: [-0.06, 0.97] },
  { color: rust, width: 1.2, lies: [0.62, 0.24], runs: [0.02, 1] },
  { color: soot, width: 1.1, lies: [0.18, 0.56], runs: [0, 1.09], lift: 0.5 },
  { color: copper, width: 1.4, lies: [0.44, 0.1], runs: [-0.09, 0.98], lift: 0.7 },
  { color: umber, width: 1.2, lies: [0.05, 0.34], runs: [0, 1] },
  { color: rust, width: 1.5, lies: [0.22, 0], runs: [-0.03, 1.02] },
  { color: bark, width: 1.3, lies: [0, 0.2], runs: [0, 1.06] },
  { color: copper, width: 1.1, lies: [0.14, 0], runs: [-0.08, 1] },
]
/** The nest is wound of single threads, like the tree that carries it. */
export const back = behind.map(lay)
export const front = before.map((way, i) => lay(way, i + 3))
/** What the front of the nest hides. */
const edgeOf = (depth: number) => lay({ color: '', width: 0, lies: [depth, depth], runs: [0, 1] }, 0).line
/** The hollow behind the birds. */
export const hollow = `M${[...edgeOf(-1), ...edgeOf(0).slice().reverse()].map(at).join('L')}Z`
export const bowl = `M${[...edgeOf(0.02), ...edgeOf(0.95).slice().reverse()].map(at).join('L')}Z`

function at([x, y]: Spot) {
  return `${x.toFixed(2)} ${y.toFixed(2)}`
}
/** A thread grows thin towards both ends. */
export function ribbon(line: readonly Spot[], width: number) {
  const last = line.length - 1
  const sides = [1, -1].map((side) =>
    line.map(([x, y], i): Spot => {
      const [[ax, ay], [bx, by]] = [line[Math.max(0, i - 1)] ?? [x, y], line[Math.min(last, i + 1)] ?? [x, y]]
      const long = Math.hypot(bx - ax, by - ay) || 1
      const half = (side * width * (0.16 + 0.84 * smooth(Math.min(i, last - i) / 7))) / 2
      return [x - ((by - ay) / long) * half, y + ((bx - ax) / long) * half]
    }),
  )
  return `M${[...(sides[0] ?? []), ...(sides[1] ?? []).reverse()].map(at).join('L')}Z`
}
export interface Place {
  x: number
  y: number
  scale: number
}
