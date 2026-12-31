type Point = readonly [x: number, y: number]

/** Two strands that wind round each other along a line. A line and its direction are asked for at every step. */
function wind(steps: number, turns: number, wide: number, at: (t: number) => { point: Point; angle: number }) {
  return [0, Math.PI].map((phase) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps
      const { point, angle } = at(t)
      const off = Math.sin(t * turns * Math.PI * 2 + phase) * wide
      return `${(point[0] - Math.sin(angle) * off).toFixed(1)} ${(point[1] + Math.cos(angle) * off).toFixed(1)}`
    }),
  )
}
/** A thread between two people, bowed a little like a branch. */
export function branch([ax, ay]: Point, [bx, by]: Point, bow: number) {
  const angle = Math.atan2(by - ay, bx - ax)
  const long = Math.hypot(bx - ax, by - ay)
  const cx = (ax + bx) / 2 - Math.sin(angle) * bow
  const cy = (ay + by) / 2 + Math.cos(angle) * bow
  return wind(40, Math.max(1, Math.round(long / 44)), 3.4, (t) => {
    const u = 1 - t
    return {
      point: [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by],
      angle: Math.atan2(u * (cy - ay) + t * (by - cy), u * (cx - ax) + t * (bx - cx)),
    }
  }).map((points) => 'M' + points.join('L'))
}
/** A cord laid round a sheet of paper. It closes on itself, so the turns always come out whole. */
export function hem(width: number, height: number, inset: number, round: number) {
  const across = width - 2 * inset - 2 * round
  const down = height - 2 * inset - 2 * round
  if (across <= 0 || down <= 0) return []
  const arc = (Math.PI / 2) * round
  const sides = [across, down, across, down]
  const starts: Point[] = [
    [inset + round, inset],
    [width - inset, inset + round],
    [width - inset - round, height - inset],
    [inset, height - inset - round],
  ]
  const all = 2 * (across + down) + 4 * arc
  const at = (t: number) => {
    let left = t * all
    let side = 0
    while (side < 3 && left > (sides[side] ?? 0) + arc) left -= (sides[side++] ?? 0) + arc
    const [x, y] = starts[side] ?? [0, 0]
    const straight = sides[side] ?? 0
    const angle = (side * Math.PI) / 2
    const [dx, dy] = [Math.cos(angle), Math.sin(angle)]
    const go = Math.min(left, straight)
    const turn = Math.max(0, left - straight) / round
    const [ahead, aside] = [go + Math.sin(turn) * round, (1 - Math.cos(turn)) * round]
    return { point: [x + dx * ahead - dy * aside, y + dy * ahead + dx * aside] as const, angle: angle + turn }
  }
  return wind(Math.round(all / 4), Math.round(all / 30), 2.6, at).map((points) => 'M' + points.join('L') + 'Z')
}
