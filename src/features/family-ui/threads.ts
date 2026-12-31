/** The colour of undyed linen thread. */
export const undyed = '#c4b9ae'
const amplitude = 1.7
const pitch = 30

type Spot = readonly [x: number, y: number]
/** Lays one strand of a twisted cord along a path. */
export function twist(path: Spot[], strand: number, count: number) {
  const facing: number[] = []
  let length = 0
  const points = path.map((spot, i): Spot => {
    const a = path[Math.max(0, i - 1)] ?? spot
    const b = path[Math.min(path.length - 1, i + 1)] ?? spot
    length += Math.hypot(spot[0] - a[0], spot[1] - a[1])
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const phase = (length / pitch + strand / count) * Math.PI * 2
    const off = Math.sin(phase) * amplitude
    facing.push(Math.cos(phase))
    return [spot[0] - ((b[1] - a[1]) / size) * off, spot[1] + ((b[0] - a[0]) / size) * off]
  })
  return { points, facing }
}
