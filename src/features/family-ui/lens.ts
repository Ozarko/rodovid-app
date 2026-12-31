import { destination, type View } from './scene'
import { unit } from './branches'
export interface Lens {
  x: number
  y: number
  scale: number
  ink: number
}
export function target(view: View, w: number, h: number, home: Lens): Lens {
  const mode = destination(view)
  if (mode === 'canopy') return home
  let scale = Math.min(w / 420, h / 450)
  let x = 428,
    y = 244
  const ink = 0.038
  const el = view.anchor
  if (mode === 'tree' && el instanceof SVGSVGElement) {
    const m = el.querySelector('g')?.getScreenCTM()
    if (m) {
      if (m.a <= 0) return home
      scale = m.a / unit
      x += (w / 2 - m.e) / scale
      y += (h / 2 - m.f) / scale
    }
  } else if (mode === 'person') {
    const box = portrait(el)
    scale = Math.max(6, h / 91)
    if (box) {
      x += (w / 2 - box.left - box.width / 2) / scale
      y += (h / 2 - box.top - box.height / 2) / scale
    }
  }
  return stops(mode, { x, y, scale, ink })
}
function stops(mode: string, lens: Lens) {
  let { x, y, scale, ink } = lens
  if (mode === 'archive') {
    x = 512
    y = 246
    scale *= 1.45
  } else if (mode === 'evidence') {
    x = 553
    y = 315
    scale *= 2.5
  } else if (mode === 'research') {
    x = 590
    y = 312
  } else if (mode === 'account') {
    x = 370
    y = 385
    ink = 0.045
  } else if (mode === 'desk') {
    x = 410
    y = 510
    ink = 0.025
  }
  return { x, y, scale, ink }
}

function portrait(el?: Element) {
  return el?.querySelector('span')?.getBoundingClientRect()
}
