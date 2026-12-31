import { twist, undyed } from './threads'
import type { Cord } from './yarn'

export type Spot = readonly [number, number]
interface Style {
  key: string
  space: Cord['space']
  colors: string[]
}

/** Even steps, so the twist has the same pitch on every page. */
function paced(corners: Spot[]) {
  return corners.flatMap((a, i): Spot[] => {
    const b = corners[i + 1]
    if (!b) return [a]
    const steps = Math.min(240, Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)))
    return Array.from({ length: steps }, (_, n) => [
      a[0] + ((b[0] - a[0]) * n) / steps,
      a[1] + ((b[1] - a[1]) * n) / steps,
    ])
  })
}
export function cord(corners: Spot[], { key, space, colors }: Style): Cord[] {
  const path = paced(corners)
  // One strand has nothing to twist around, so it lies straight.
  if (colors.length === 1) return [{ key: `${key}|0`, points: path, color: colors[0] ?? undyed, width: 1.4, space }]
  return colors.map((color, i) => {
    const { points, facing } = twist(path, i, colors.length)
    return {
      key: `${key}|${String(i)}`,
      points,
      shade: facing.map((side) => 1.05 + side * 0.14),
      color,
      width: 1.7,
      space,
    }
  })
}
