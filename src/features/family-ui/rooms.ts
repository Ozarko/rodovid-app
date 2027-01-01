import { radius, type Point } from './layout.ts'
import type { Spot } from './strand.ts'

/** No face or name reaches farther than this from the middle of its person. */
const far = 256
const cellOf = (x: number, y: number) => Math.floor(x / far) * 65536 + Math.floor(y / far)
const around = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j] as const))
/** Room that belongs to a face and a name, where no twig may grow. Only the nearest people are asked, not the whole family. */
export function taken(points: Point[]) {
  const cells = new Map<number, { x: number; y: number; r: number; wide: number; p: Point['p'] }[]>()
  for (const { x, y, p, generation } of points) {
    const room = { x, y, p, r: radius, wide: generation || x ? 84 : 150 }
    for (const [i, j] of around) {
      const key = cellOf(x + i * far, y + j * far)
      cells.set(key, [...(cells.get(key) ?? []), room])
    }
  }
  return ([x, y]: Spot) =>
    !!cells.get(cellOf(x, y))?.some((room) => {
      const dx = Math.abs(x - room.x)
      const dy = y - room.y
      return (
        Math.hypot(dx, dy) < room.r + 8 || (dx < room.wide && dy < 0 && dy > -room.r - (room.wide > 100 ? 118 : 58) - (room.p.tie ? 18 : 0))
      )
    })
}
