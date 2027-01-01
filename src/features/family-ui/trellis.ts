import { chance } from './strand'
import { undyed } from './threads'
import { cord, type Spot } from './twine'
import { page, type Cord } from './yarn'

/** A trunk is alive, so it is never quite straight. Whatever is tied to it has to know how far it leans. */
const lean = (y: number, side: number) => side * (4 * Math.sin(y / 97) + 2.5 * Math.sin(y / 41 + side))
function trunk(x: number, [top, bottom]: [number, number], side: number): Spot[] {
  const steps = Math.max(2, Math.round(Math.abs(bottom - top) / 28))
  return Array.from({ length: steps + 1 }, (_, i): Spot => {
    const y = top + ((bottom - top) * i) / steps
    return [x + lean(y, side), y]
  })
}
/** Near the ground the strands of a trunk come together, so that its roots grow out of it and the rope is not cut off. */
function gathered(strands: Cord[]): Cord[] {
  const middle = (i: number, axis: 0 | 1) => strands.reduce((sum, { points }) => sum + (points[i]?.[axis] ?? 0), 0) / strands.length
  return strands.map((strand) => ({
    ...strand,
    points: strand.points.map(([x, y], i, { length }): Spot => {
      const loose = Math.min(1, 0.4 + (length - 1 - i) / 26)
      return loose === 1 ? [x, y] : [middle(i, 0) + (x - middle(i, 0)) * loose, middle(i, 1) + (y - middle(i, 1)) * loose]
    }),
  }))
}
/** A trunk begins where a thread reaches it and goes up and down from there, so the whole frame is one branching thread. */
function post(x: number, [top, joint, bottom]: [number, number, number], side: number, colors: string[]) {
  const part = (key: string, end: number) =>
    cord(trunk(x, [joint, end], side), { key: `${key}${String(side)}`, space: page, colors })
  return [...(joint > top ? part('bole', top) : []), ...gathered(part('trunk', bottom))]
}
/** The two trunks part into roots under the last words. */
function roots(x: number, bottom: number, side: number, colors: string[]) {
  const random = chance(`root${String(side)}`)
  return Array.from({ length: 5 }, (_, i) => {
    const reach = (i - 1.4) * 34 * side + (random() - 0.5) * 18
    const fall = 70 + random() * 46
    const path = Array.from({ length: 13 }, (_, n): Spot => {
      const t = n / 12
      return [x + lean(bottom, side) + reach * t * t, bottom - 10 + fall * (1 - (1 - t) ** 2)]
    })
    return cord(path, {
      key: `foot${String(side)}${String(i)}`,
      space: page,
      colors: [colors[i % colors.length] ?? undyed],
    }).map((root) => ({ ...root, tapers: true }))
  }).flat()
}
/** A garland tied to both trunks. It parts two chapters without a ruled line. */
function garland([left, right]: [number, number], y: number, at: number, colors: string[]) {
  const random = chance(`garland${String(at)}`)
  const start = left + lean(y - 26, -1)
  const width = right + lean(y - 26, 1) - start
  return [0, 1].flatMap((strand) => {
    const phase = random() * 6.3
    const steps = Math.max(12, Math.round(width / 6))
    const path = Array.from({ length: steps + 1 }, (_, i): Spot => {
      const x = (width * i) / steps
      const lift = 26 * (Math.exp(-x / 16) + Math.exp(-(width - x) / 16))
      const wave = Math.sin(x / 74 + phase) * 3 + Math.sin(x / 29 + phase) * 1.2
      return [start + x, y - lift + wave * Math.min(1, x / 60, (width - x) / 60)]
    })
    return cord(path, {
      key: `garland${String(at)}${String(strand)}`,
      space: page,
      colors: [strand ? undyed : (colors[at % colors.length] ?? undyed)],
    })
  })
}
/** Where the portrait of a story stands. The face itself may still be on its way there, and its ring must not be tied to the air. */
export const seatOf = (root: ParentNode) => root.querySelector('.identity .shot')
/** The story of one person hangs between two trunks, and every chapter is parted by threads that join them. */
export function framed(frame: Element, colors: string[]): Cord[] {
  const box = frame.getBoundingClientRect()
  const down = window.scrollY
  const top = (document.querySelector('.rail')?.getBoundingClientRect().bottom ?? 0) - 2
  const bottom = box.bottom + down
  const strands = [...colors, undyed]
  const face = seatOf(frame)?.getBoundingClientRect()
  const breaks = [...frame.querySelectorAll('[data-divide]')].map((part) => part.getBoundingClientRect().top + down)
  // The portrait hangs on the left trunk, and the first garland reaches over to the right one.
  const sides = [
    [box.left, -1, face?.width ? face.top + down + face.height / 2 - 46 : top],
    [box.right, 1, (breaks[0] ?? top + 26) - 26],
  ] as const
  const holder: Cord[] = face?.width
    ? cord(
        Array.from({ length: 9 }, (_, i): Spot => {
          const t = i / 8
          const y = face.top + down + face.height / 2
          const from = box.left + lean(y - 46, -1)
          return [from + (face.left - 7 - from) * t, y - 46 * (1 - t) ** 2]
        }),
        { key: 'holder', space: page, colors },
      )
    : []
  const parts = breaks.flatMap((y, i) => garland([box.left, box.right], y, i, colors))
  return [
    ...parts,
    ...holder,
    ...sides.flatMap(([x, side, joint]) => [
      ...post(x, [top, Math.max(top, joint), bottom], side, strands),
      ...roots(x, bottom, side, strands),
    ]),
  ]
}
