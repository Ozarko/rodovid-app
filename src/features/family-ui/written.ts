import { zoomTransform, type ZoomTransform } from 'd3'
import { useLayoutEffect } from 'react'
import { room } from './camera'
import type { Node } from './graph'
import type { Point } from './layout'
import { named } from './names'

const pen = (family: string) => {
  const ink = document.createElement('canvas').getContext('2d')
  const known = new Map<string, number>()
  return (text: string, chosen: boolean) => {
    const key = `${chosen ? '17' : '13'}px ${text}`
    const width = known.get(key)
    if (width !== undefined) return width
    if (ink) ink.font = `600 ${chosen ? '17' : '13'}px ${family}`
    const now = (ink?.measureText(text).width ?? text.length * 8) + 4
    known.set(key, now)
    return now
  }
}
/** On a phone names are written wherever they have room, each time the camera stops. */
export function useNames(field: React.RefObject<HTMLElement | null>, points: Point[], current: Node, size: { w: number; h: number }) {
  useLayoutEffect(() => {
    const el = field.current
    const phone = size.w > 0 && size.w < 700
    el?.toggleAttribute('data-written', phone)
    if (!el || !phone) return
    const width = pen(getComputedStyle(el).fontFamily)
    let written = 1
    const write = ({ k, x, y }: ZoomTransform) => {
      written = k
      el.removeAttribute('data-stale')
      const shown = named(points, current, { k, x, y }, { ...size, room, width })
      el.querySelectorAll<HTMLElement>('[data-person]').forEach((person) => {
        const aside = shown.get(person.dataset.person ?? '')
        person.toggleAttribute('data-named', aside !== undefined)
        person.style.setProperty('--aside', String(aside ?? 0))
        // A name written now has the size of this distance, whatever it had before.
        person.style.setProperty('--zoom', String(k))
      })
    }
    const rest = (event: Event) => {
      write((event as CustomEvent<ZoomTransform>).detail)
    }
    // Names of another size would grow or shrink with the tree, and to keep their size costs a phone every frame.
    const fly = (event: Event) => {
      const { k } = (event as CustomEvent<ZoomTransform>).detail
      if (Math.abs(k / written - 1) > 0.15) el.toggleAttribute('data-stale', true)
    }
    write(zoomTransform(el))
    el.addEventListener('rest', rest)
    el.addEventListener('lens', fly)
    return () => {
      el.removeEventListener('lens', fly)
      el.removeEventListener('rest', rest)
    }
  }, [field, points, current, size])
}
