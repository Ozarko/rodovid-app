import { chance } from './strand'
import { undyed } from './threads'
import { cord, type Spot } from './twine'
import { page, type Cord } from './yarn'

/** A trunk is alive, so it is never quite straight. */
function trunk(x: number, top: number, bottom: number, side: number): Spot[] {
  const steps = Math.max(2, Math.round((bottom - top) / 28))
  return Array.from({ length: steps + 1 }, (_, i): Spot => {
    const y = top + ((bottom - top) * i) / steps
    return [x + side * (4 * Math.sin(y / 97) + 2.5 * Math.sin(y / 41 + side)), y]
  })
}
/** The two trunks part into roots under the last words. */
function roots(x: number, bottom: number, side: number, colors: string[]) {
  const random = chance(`root${String(side)}`)
  return Array.from({ length: 5 }, (_, i) => {
    const reach = (i - 1.4) * 34 * side + (random() - 0.5) * 18
    const fall = 70 + random() * 46
    const path = Array.from({ length: 13 }, (_, n): Spot => {
      const t = n / 12
      return [x + reach * t * t, bottom - 6 + fall * (1 - (1 - t) ** 2)]
    })
    return cord(path, {
      key: `foot${String(side)}${String(i)}`,
      space: page,
      colors: [colors[i % colors.length] ?? undyed],
    })
  }).flat()
}
/** A garland tied to both trunks. It parts two chapters without a ruled line. */
function garland([left, right]: [number, number], y: number, at: number, colors: string[]) {
  const random = chance(`garland${String(at)}`)
  const width = right - left
  return [0, 1].flatMap((strand) => {
    const phase = random() * 6.3
    const steps = Math.max(12, Math.round(width / 18))
    const path = Array.from({ length: steps + 1 }, (_, i): Spot => {
      const x = (width * i) / steps
      const lift = 26 * (Math.exp(-x / 16) + Math.exp(-(width - x) / 16))
      const wave = Math.sin(x / 74 + phase) * 3 + Math.sin(x / 29 + phase) * 1.2
      return [left + x, y - lift + wave * Math.min(1, x / 60, (width - x) / 60)]
    })
    return cord(path, {
      key: `garland${String(at)}${String(strand)}`,
      space: page,
      colors: [strand ? undyed : (colors[at % colors.length] ?? undyed)],
    })
  })
}
/** The story of one person hangs between two trunks, and every chapter is parted by threads that join them. */
export function framed(frame: Element, colors: string[]): Cord[] {
  const box = frame.getBoundingClientRect()
  const down = window.scrollY
  const top = (document.querySelector('.rail')?.getBoundingClientRect().bottom ?? 0) - 2
  const bottom = box.bottom + down
  const strands = [...colors, undyed]
  const sides = [
    [box.left, -1],
    [box.right, 1],
  ] as const
  const face = frame.querySelector('.identity .face')?.getBoundingClientRect()
  const holder: Cord[] = face?.width
    ? cord(
        Array.from({ length: 9 }, (_, i): Spot => {
          const t = i / 8
          const y = face.top + down + face.height / 2
          return [box.left + (face.left - 7 - box.left) * t, y - 46 * (1 - t) ** 2]
        }),
        { key: 'holder', space: page, colors },
      )
    : []
  const parts = [...frame.querySelectorAll('[data-divide]')].flatMap((part, i) =>
    garland([box.left, box.right], part.getBoundingClientRect().top + down, i, colors),
  )
  return [
    ...parts,
    ...holder,
    ...sides.flatMap(([x, side]) => [
      ...cord(trunk(x, top, bottom, side), { key: `trunk${String(side)}`, space: page, colors: strands }),
      ...roots(x, bottom, side, strands),
    ]),
  ]
}
