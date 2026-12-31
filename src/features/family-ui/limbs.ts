import { framed } from './trellis'
import { cord, type Spot } from './twine'
import { fixed, page, type Cord } from './yarn'
import { undyed } from './threads'

const copper = '#a3442c'
/** A quarter turn, so a branch leaves the trunk the way a twig does. */
function bend([x, y]: Spot, r: number): Spot[] {
  return Array.from({ length: 9 }, (_, i) => {
    const a = (i / 8) * (Math.PI / 2)
    return [x + r * (1 - Math.cos(a)), y - r + r * Math.sin(a)]
  })
}
/** The line under the menu is one thread. Under the open section it is dyed. */
function rail(root: ParentNode, width: number): Cord[] {
  const bar = root.querySelector('.rail')?.getBoundingClientRect()
  if (!bar) return []
  const y = bar.bottom - 2
  const line = ([from, to]: [number, number], key: string, color: string, lower = 0) =>
    cord(
      [
        [from, y + lower],
        [to, y + lower],
      ],
      { key, space: fixed, colors: [color] },
    )
  const link = root.querySelector('.active-thread')?.closest('a')?.getBoundingClientRect()
  // On a phone the sections sit at the bottom and mark the open one themselves.
  const open = (lower: number) =>
    link && width > 850 ? line([link.left, link.right], `open${String(lower)}`, copper, lower) : []
  return [...line([0, width], 'rail', undyed), ...open(0), ...open(1)]
}
function ring(face: Element | null, down: number, colors: string[]): Cord[] {
  const box = face?.getBoundingClientRect()
  if (!box?.width) return []
  const r = box.width / 2 + 7
  const circle = Array.from({ length: 49 }, (_, i): Spot => {
    const a = (i / 48) * Math.PI * 2 + Math.PI
    return [box.left + box.width / 2 + r * Math.cos(a), box.top + down + box.height / 2 + r * Math.sin(a)]
  })
  return cord(circle, { key: 'ring', space: page, colors }).map((thread) => ({ ...thread, heart: true }))
}
/** Where the menu ends, or the top of the window when there is none. */
export const menuEdge = () => document.querySelector('.rail')?.getBoundingClientRect().bottom ?? 0
/** Right edge of the headings and their column. */
export function textEdge() {
  const frame = document.querySelector('main [data-frame]')
  if (frame) return frame.getBoundingClientRect().right
  return Math.max(0, ...headings(document).map((el) => el.getBoundingClientRect().right))
}
function headings(root: ParentNode) {
  const heads = [...root.querySelectorAll<HTMLElement>('main h1, main h2')]
  return heads.filter((el) => el.offsetWidth && !el.closest('nav, aside, dialog, .explore'))
}
/** Where the trunk starts: at the portrait, or at the thread under the menu. */
function rootOf(root: ParentNode, x: number): Spot[] {
  const face = root.querySelector('main .identity .face')?.getBoundingClientRect()
  if (!face?.width) return [[x, menuEdge() + 1]]
  const top = face.top + scrollY + face.height / 2
  const turn = Array.from({ length: 9 }, (_, i): Spot => {
    const a = (i / 8) * (Math.PI / 2)
    return [x + 12 - 12 * Math.sin(a), top + 12 - 12 * Math.cos(a)]
  })
  return [[face.left - 7, top], ...turn]
}
/** A trunk runs beside the text, and a branch leaves it under every heading. */
function limbs(root: ParentNode, colors: string[]): Cord[] {
  const frame = root.querySelector('main [data-frame]')
  if (frame) return [...framed(frame, colors), ...ring(root.querySelector('main .identity .face'), scrollY, colors)]
  const heads = headings(root)
  if (!heads.length) return []
  const face = root.querySelector('main .identity .face')
  const left = Math.min(...[...heads, ...(face ? [face] : [])].map((el) => el.getBoundingClientRect().left))
  const x = left > 60 ? left - 34 : Math.max(6, left - 10)
  const branches = heads
    // The name beside a portrait already hangs on its ring.
    .filter((el) => !el.closest('.identity'))
    .map((el): [y: number, end: number] => {
      const { bottom, right } = el.getBoundingClientRect()
      return [bottom + scrollY + 9, right]
    })
  const start = rootOf(root, x)
  const foot = (branches.at(-1)?.[0] ?? 0) - 16
  const stem = foot > (start.at(-1)?.[1] ?? 0) ? cord([...start, [x, foot]], { key: 'stem', space: page, colors }) : []
  const twigs = branches.flatMap(([y, end], i) =>
    cord([...bend([x, y], 16), [end, y]], { key: `limb${String(i)}`, space: page, colors: [colors[i % 2] ?? undyed] }),
  )
  return [...twigs, ...stem, ...ring(face, scrollY, colors)]
}
/** Everything on an ordinary page that is drawn with thread. */
export function pageCords(width: number) {
  const dyes = document.querySelector<HTMLElement>('main .identity .face')?.dataset.dyes
  const colors = dyes?.split(' ') ?? [copper, undyed]
  return { frame: rail(document, width), limbs: limbs(document, colors) }
}
export function railCords(width: number) {
  return rail(document, width)
}
