import type { Strand } from './weave'

type Place = Record<'left' | 'top' | 'scale' | 'dpr' | 'w' | 'h', number>
/** A still picture of the forest for browsers without WebGL. */
export function paint(host: HTMLElement, strands: Strand[], { left, top, scale, dpr, w, h }: Place) {
  const picture = document.createElement('canvas')
  picture.width = w
  picture.height = h
  const ctx = picture.getContext('2d')
  if (!ctx) return
  ctx.scale(scale * dpr, scale * dpr)
  ctx.translate(-left, -top)
  for (const { points, color, size } of strands) {
    ctx.strokeStyle = color
    ctx.lineWidth = Math.max(0.83 / scale, size)
    ctx.beginPath()
    for (const p of points) ctx.lineTo(p.x, p.y)
    ctx.stroke()
  }
  host.style.backgroundImage = 'url(' + picture.toDataURL() + ')'
}
