import { Link } from '@tanstack/react-router'
import {
  memo,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { surfaced, useArrival } from './arrival'
import type { Thread } from './strand'
import { useCamera, type Stand } from './camera'
import { hiddenKin } from './circle'
import { Beside } from './Beside'
import { Controls } from './Controls'
import { Courier } from './Courier'
import { Era } from './Era'
import { Face } from './Face'
import { likely } from './certainty'
import { useGlide } from './glide'
import type { Graph, Node } from './graph'
import { radius, row, type Point } from './layout'
import { useLife } from './lives'
import { useNames } from './written'
import { useReach, widen, type Reach } from './reach'
import { prepare, sheetOf } from './sheet'
import { useSight } from './onscreen'
import { SceneContext } from './Wood'

const directions: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
}
/** The nearest person towards an arrow key. */
export function neighbour(points: Point[], from: Point, key: string) {
  const [dx, dy] = directions[key] ?? [0, 0]
  let best: Point | undefined
  let least = Infinity
  for (const point of points) {
    const x = point.x - from.x
    const y = point.y - from.y
    const ahead = x * dx + y * dy
    const aside = Math.abs(x * dy) + Math.abs(y * dx)
    if (ahead <= 0 || (dx && aside > row / 2)) continue
    const cost = ahead + aside * 2
    if (cost < least) [best, least] = [point, cost]
  }
  return best
}
interface MapProps {
  graph: Graph
  current: Node
  pick: (id: string) => void
  /** The way from the first screen is long. From a page nobody should wait for the people. */
  grows: boolean
  stand: Stand
}
/** Arrow keys lead from one person to the next. */
function useSteps(field: React.RefObject<HTMLDivElement | null>, points: Point[], show: (point: Point) => void) {
  const now = useRef({ points, show })
  useLayoutEffect(() => {
    now.current = { points, show }
  })
  return useCallback(
    (event: React.KeyboardEvent, id: string) => {
      const { points, show } = now.current
      const from = points.find(({ p }) => p.id === id)
      const next = from && neighbour(points, from, event.key)
      if (!next) return
      event.preventDefault()
      const face = field.current?.querySelector<HTMLElement>(`[data-person="${CSS.escape(next.p.id)}"]`)
      face?.focus({ preventScroll: true })
      show(next)
    },
    [field],
  )
}
/** The chosen person becomes a link to their story, and the focus stays with them. */
function useFocus(field: React.RefObject<HTMLDivElement | null>, id: string) {
  useLayoutEffect(() => {
    if (document.activeElement === document.body)
      field.current?.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true })
  }, [field, id])
}
/** Shows more or less of the family once it is laid out. Answers whether that was still wanted. */
async function spread(graph: Graph, current: Node, next: Reach) {
  const wanted = await prepare(graph, current, next)
  if (wanted) widen(next)
  return wanted
}
export function MapView({ graph, current, pick, grows, stand }: MapProps) {
  const reach = useReach()
  const { circle, network, points } = useMemo(() => sheetOf(graph, current, reach), [graph, current, reach])
  const { field, move, home, show, size } = useCamera(current, points, { ...stand, reach })
  const scene = useContext(SceneContext)
  const life = useLife()
  const { here: come, wait } = useArrival(points, grows)
  const here = useSight(field, points, come)
  useGlide(field, points, here, current.id)
  useNames(field, here, current, size)
  useLayoutEffect(() => {
    if (field.current) return scene.bind(network, field.current)
  }, [scene, network, field])
  useFocus(field, current.id)
  const step = useSteps(field, points, show)
  return (
    <>
      <div className="canvas">
        <div className="stage">
          <div
            ref={field}
            className="field"
            role="group"
            aria-label="Родинне дерево. Стрілки ведуть до сусідніх людей, Enter вибирає."
          >
            <Sheet size={size}>
              <PlainThreads threads={network.threads} />
            </Sheet>
            <div className="people">
              {here.map((point) => (
                <Person
                  key={point.p.id}
                  point={point}
                  {...life(point.p.id)}
                  chosen={point.p.id === current.id}
                  more={hiddenKin(graph, circle, point.p.id)}
                  wait={wait(point.generation)}
                  pick={pick}
                  step={step}
                />
              ))}
              <Beside points={points} />
              <div className="gone" aria-hidden inert />
            </div>
            <Sheet size={size} sky>
              <Courier points={points} id={current.id} />
            </Sheet>
          </div>
        </div>
        <div className="journey" aria-hidden />
      </div>
      <Era points={points} field={field} />
      <Controls reach={reach} widen={(next) => spread(graph, current, next)} move={move} home={home} />
    </>
  )
}
/** A drawing as large as the screen, under the people or above them. Its zero is the middle of the field. */
function Sheet({
  size: { w, h },
  sky,
  children,
}: {
  size: { w: number; h: number }
  sky?: boolean
  children: ReactNode
}) {
  return (
    <svg
      aria-hidden
      data-sky={sky}
      style={{ left: -w / 2, top: -h / 2, width: w, height: h }}
      viewBox={w ? [-w / 2, -h / 2, w, h].join(' ') : undefined}
    >
      <g data-cloth>{children}</g>
    </svg>
  )
}
interface PersonProps {
  point: Point
  chosen: boolean
  more: number
  /** Milliseconds until a new face surfaces: first the threads arrive, then the people. */
  wait: number
  years: string | undefined
  past: boolean | undefined
  photo: string | undefined
  pick: (id: string) => void
  step: (event: React.KeyboardEvent, from: string) => void
}
/** Room for a name above a portrait. */
const caption = 150
/** A long surname gets smaller letters. It is never cut. */
function letters(name: string, chosen: boolean) {
  const longest = Math.max(...name.split(/[\s-]+/).map((word) => word.length))
  return Math.min(chosen ? 34 : 17, (chosen ? 290 : 160) / (longest * 0.64))
}
function Person({ point, chosen, wait, ...rest }: PersonProps) {
  // A face surfaces once. Later choices must not replay it.
  const [delay] = useState(wait)
  const [opens] = useState(chosen)
  const r = radius
  const wide = chosen ? 320 : 164
  return (
    <div
      className="spot"
      data-opens={opens || undefined}
      onAnimationEnd={surfaced}
      style={{
        left: point.x - wide / 2,
        top: point.y - r - caption,
        width: wide,
        height: r * 2 + caption,
        animationDelay: `${String(delay)}ms`,
      }}
    >
      <Card {...rest} id={point.p.id} name={point.p.display_name} near={point.near} unsure={!!point.p.tie} r={r} chosen={chosen} />
    </div>
  )
}
interface CardProps extends Omit<PersonProps, 'point' | 'wait'> {
  id: string
  name: string
  near: Point['near']
  /** The place in the family is not proven. */
  unsure: boolean
  r: number
}
/** Most people only move when someone else is chosen, so they are not drawn again. */
const Card = memo(function Card({ id, name, near, unsure, r, chosen, more, years, past, photo, pick, step }: CardProps) {
  const shared = {
    className: 'person',
    'data-person': id,
    'data-near': near,
    style: {
      '--face': `${String(r * 2)}px`,
      '--letters': `${String(letters(name, chosen))}px`,
    } as React.CSSProperties,
    onKeyDown: (event: React.KeyboardEvent) => {
      step(event, id)
    },
  }
  if (chosen)
    return (
      <Link {...shared} to="/ui/person/$id" params={{ id }} aria-current="true" draggable={false}>
        <b>{name}</b>
        {unsure && <em>{likely}</em>}
        <small>
          {years && <span>{years}</span>} <u>Відкрити історію</u>
        </small>
        <span className="likeness">
          <Face id={id} photo={photo} chosen />
        </span>
      </Link>
    )
  return (
    <button
      {...shared}
      title={name}
      aria-label={[name, unsure && likely, years, more && `ще ${String(more)} поза екраном`].filter(Boolean).join(', ')}
      tabIndex={-1}
      onClick={() => {
        pick(id)
      }}
    >
      <b>{name}</b>
      {unsure && <em>{likely}</em>}
      {years && <small>{years}</small>}
      <Face id={id} photo={photo} past={past} />
    </button>
  )
})
const living = () => document.documentElement.dataset.threads === 'drawn'
function watchThreads(look: () => void) {
  window.addEventListener('threads', look)
  return () => {
    window.removeEventListener('threads', look)
  }
}
/** Shown only when the browser cannot draw the living branches. */
function PlainThreads({ threads }: { threads: Thread[] }) {
  const drawn = useSyncExternalStore(watchThreads, living, () => true)
  // One path per dye: a path per thread would make every choice slow.
  const dyes = useMemo(() => {
    // Nobody sees these lines where the living ones are drawn, and writing them out takes time at every choice.
    if (drawn) return []
    const paths = new Map<string, string>()
    for (const { points, color } of threads)
      paths.set(color, (paths.get(color) ?? '') + 'M' + points.map((spot) => spot.map(Math.round).join(' ')).join('L'))
    return [...paths]
  }, [threads, drawn])
  return (
    <g className="plain" aria-hidden fill="none" strokeWidth="1.4">
      {dyes.map(([color, d]) => (
        <path key={color} d={d} stroke={color} />
      ))}
    </g>
  )
}
