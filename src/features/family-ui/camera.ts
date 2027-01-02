import { easeCubicInOut, select, zoom, zoomIdentity, zoomTransform } from 'd3'
import { useCallback, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import type { Node } from './graph'
import { kinFrame, type Frame } from './kinframe'
import { many, type Point } from './layout'
import { dots } from './names'
import { useApproach } from './approach'
import { flightTime } from './pace'
import type { Reach } from './reach'
import { useTravel } from './travel'

type Transform = typeof zoomIdentity
/** Below this zoom names would be unreadable, so only the branches and faces remain. */
export const legible = 0.5
/** A phone is small and is held by older hands too, so there the names are written larger much earlier. */
const clear = 0.76
export const slim = (w: number) => w < 700
const reading = 0.86
/** From here the largest family fits on a phone. */
const farthest = 0.01

function useSize(field: React.RefObject<HTMLDivElement | null>) {
  const [size, resize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    if (!field.current) return
    const stage = field.current.parentElement
    if (!stage) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) resize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    observer.observe(stage)
    return () => {
      observer.disconnect()
    }
  }, [field])
  return size
}
/** The navigation and the search lie over the top of the tree. */
const header = (w: number) => (slim(w) ? 124 : 104)
/** The buttons lie over the bottom of it. */
const floor = 76
/** The part of a phone that the header, the years and the buttons leave free for the family. */
export const room = { top: 156, bottom: 120 }
/** The whole family with its names and the beginning of its roots. */
function whole(points: Point[], { w, h }: { w: number; h: number }): Frame {
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  const [left, right] = [Math.min(...xs) - 110, Math.max(...xs) + 110]
  const [top, bottom] = [Math.min(...ys) - 180, Math.max(...ys) + 270]
  // From afar a name keeps its size, so the topmost one needs its own room under the header.
  const lid = header(w) + 32
  const free = h - lid - floor
  const k = Math.min(1.1, w / (right - left), free / (bottom - top))
  return { k, x: (left + right) / 2, y: (top + bottom) / 2 - (lid - floor) / 2 / k }
}
export const place = ({ k, x, y }: Frame) => zoomIdentity.scale(k).translate(-x, -y)
/** The chosen person stands a little below the middle: the branch grows upwards. A phone shows the closest family too. */
function portrait(current: Node, points: Point[], size: { w: number; h: number }, zoom = 0): Frame {
  if (slim(size.w)) return kinFrame(points, current, size, room)
  const k = Math.max(points.length > many ? 0.8 : 1, zoom)
  return { k, x: 0, y: (-size.h * 0.07) / k }
}
/** A wide family is first seen around the chosen person: whole, it would be a thin line. */
function wide(points: Point[], size: { w: number; h: number }, all: Frame): Frame {
  if (points.length <= many) return all
  const ys = points.map(({ y }) => y)
  const tall = (size.h - header(size.w) - 32 - floor) / (Math.max(...ys) - Math.min(...ys) + 450)
  const k = Math.max(all.k, Math.min(tall, slim(size.w) ? 0.1 : 0.14))
  const half = size.w / 2 / k
  const xs = points.map(({ x }) => x)
  // The edge of the family never leaves half of the screen empty.
  const x = Math.min(Math.max(0, Math.min(...xs) - 110 + half), Math.max(...xs) + 110 - half)
  return k > all.k ? { ...all, k, x, y: all.y + (header(size.w) + 32 - floor) / 2 / all.k - (header(size.w) + 32 - floor) / 2 / k } : all
}
export type Go = (target: Transform, duration: number) => void
const isFar = (k: number) => k < (slim(innerWidth) ? clear : legible)
/** The styles and the threads follow the camera. */
function tell(el: HTMLElement, camera: Transform) {
  el.toggleAttribute('data-far', isFar(camera.k))
  el.toggleAttribute('data-dots', camera.k < dots)
  el.dispatchEvent(new CustomEvent('lens', { detail: camera }))
}
/** The words that are read from afar keep their size all the way, not only when the camera has stopped. */
function magnify(people: HTMLElement, k: number) {
  if (isFar(k))
    people.querySelectorAll<HTMLElement>('[aria-current], .beside').forEach((words) => {
      words.style.setProperty('--zoom', String(k))
    })
}

/** The field is a point in the middle of the screen, so everything is measured from there. */
function extent(this: HTMLDivElement): [[number, number], [number, number]] {
  const { clientWidth: w = 0, clientHeight: h = 0 } = this.parentElement ?? {}
  return [
    [-w / 2, -h / 2],
    [w / 2, h / 2],
  ]
}
function useLens(field: React.RefObject<HTMLDivElement | null>, leave: (camera: Transform) => void): Go {
  /** Where the camera stands, or where it is flying to. */
  const aim = useRef<Transform>(undefined)
  const keep = useEffectEvent(leave)
  const [lens] = useState(() =>
    zoom<HTMLDivElement, unknown>()
      .scaleExtent([farthest, 3])
      .clickDistance(5)
      .extent(extent)
      // A plain wheel travels between generations. Pinching or Ctrl changes the distance.
      .filter((event: MouseEvent) => (event.type === 'wheel' ? event.ctrlKey : !event.button)),
  )
  const still = useReducedMotion()
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    const map = select<HTMLDivElement, unknown>(el)
    const cloth = map.selectAll('g[data-cloth]')
    const people = el.querySelector<HTMLElement>('.people')
    let rest = 0
    let zoom = 1
    // While the camera moves, the people are a finished picture that the graphics card carries.
    const settle = () => {
      people?.removeAttribute('data-moving')
      people?.style.setProperty('--zoom', String(zoom))
      el.dispatchEvent(new CustomEvent('rest', { detail: zoomTransform(el) }))
    }
    map.call(
      lens.on('zoom', ({ transform, sourceEvent }: { transform: Transform; sourceEvent: unknown }) => {
        if (sourceEvent) aim.current = transform
        cloth.attr('transform', transform.toString())
        if (people) {
          const { x, y, k } = transform
          zoom = k
          people.style.transform = `translate3d(${String(x)}px, ${String(y)}px, 0) scale(${String(k)})`
          people.dataset.moving = ''
          magnify(people, k)
        }
        window.clearTimeout(rest)
        rest = window.setTimeout(settle, 160)
        tell(el, transform)
      }),
    )
    return () => {
      window.clearTimeout(rest)
      if (aim.current) keep(aim.current)
      map.interrupt().on('.zoom', null)
    }
  }, [lens, field])
  return useCallback(
    (target, duration) => {
      if (!field.current) return
      const map = select<HTMLDivElement, unknown>(field.current).interrupt()
      aim.current = target
      if (still || !duration) map.call(lens.transform.bind(lens), target)
      else map.transition().duration(duration).ease(easeCubicInOut).call(lens.transform.bind(lens), target)
    },
    [lens, still, field],
  )
}
export interface Stand {
  /** The camera as it was left here before. */
  start: Transform | undefined
  leave: (camera: Transform) => void
}
export function useCamera(current: Node, points: Point[], { start, leave, reach }: Stand & { reach: Reach }) {
  const field = useRef<HTMLDivElement>(null)
  const go = useLens(field, leave)
  const opened = useRef<Transform>(undefined)
  const size = useSize(field)
  const previous = useRef<{ id: string; points: Point[]; reach: Reach }>(undefined)
  const all = useMemo(() => whole(points, size), [points, size])
  useTravel(field, points, size.h, go)
  useApproach(field, { points, size }, go)
  const arrive = useEffectEvent((el: HTMLDivElement, first: boolean) => {
    // A reader who has already moved the camera keeps it, even when the window changes.
    if (!first && opened.current !== zoomTransform(el)) return
    const left = first ? start : undefined
    // A small family fits whole. A large one opens on its chosen person.
    go(left ?? place(all.k >= reading ? all : portrait(current, points, size)), 0)
    if (!left) opened.current = zoomTransform(el)
  })
  useLayoutEffect(() => {
    const el = field.current
    if (!el || !size.w) return
    const before = previous.current
    previous.current = { id: current.id, points, reach }
    const from = before && before.id !== current.id && before.points.find(({ p }) => p.id === current.id)
    if (before && before.reach !== reach) {
      go(place(wide(points, size, all)), 900)
      return
    }
    if (!from) {
      arrive(el, !before)
      return
    }
    // The family is measured from the chosen person, so re-anchor it without moving a leaf.
    const camera = zoomTransform(el)
    const [x, y] = camera.apply([from.x, from.y])
    go(zoomIdentity.translate(x, y).scale(camera.k), 0)
    go(place(portrait(current, points, size, Math.min(1.25, camera.k))), flightTime(from.x, from.y))
  }, [field, current, points, size, go, reach, all])

  function move(factor: number) {
    if (!field.current) return
    const camera = zoomTransform(field.current)
    const k = Math.min(3, Math.max(farthest, camera.k * factor))
    go(zoomIdentity.translate((camera.x * k) / camera.k, (camera.y * k) / camera.k).scale(k), 420)
  }
  /** Brings a person into view when the keyboard reaches them. */
  function show({ x, y }: Point) {
    if (field.current) go(place({ k: Math.max(reading, zoomTransform(field.current).k), x, y }), 520)
  }
  function home() {
    go(place(all), 900)
  }
  return { field, move, home, show, size }
}
