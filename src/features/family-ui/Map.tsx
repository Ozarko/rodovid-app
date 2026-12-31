import { useContext } from 'react'
import { SceneContext } from './Wood'
import { select, zoom, zoomIdentity, zoomTransform, linkRadial } from 'd3'
import { useLayoutEffect, useRef, useState, useMemo } from 'react'
import { useReducedMotion } from 'motion/react'

import type { Graph, Node } from './graph'
import { layout } from './layout'
type Point = ReturnType<typeof layout>['points'][number]
const curve = linkRadial<unknown, Point>()
  .angle((n) => n.angle)
  .radius((n) => n.r)
function useFit(svg: React.RefObject<SVGSVGElement | null>, points: Point[]) {
  const [size, resize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = svg.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return
      const { width: w, height: h } = entry.contentRect
      resize({ w, h })
    })
    observer.observe(el)
    return () => {
      observer.disconnect()
    }
  }, [svg])
  const fit = useMemo(() => {
    let w = 80,
      h = 72
    for (const { x, y } of points) {
      w = Math.max(w, Math.abs(x) + 80)
      h = Math.max(h, Math.abs(y) + 72)
    }
    return Math.min(1.55, size.w / (2 * w), size.h / (2 * h))
  }, [points, size])

  return { size, fit }
}
function useCamera(current: Node, points: Point[]) {
  const previous = useRef(points)
  const svg = useRef<SVGSVGElement>(null)
  const [lens] = useState(() => zoom<SVGSVGElement, unknown>().scaleExtent([0.001, 6]).clickDistance(5))

  const { size, fit } = useFit(svg, points)
  const still = useReducedMotion()
  useLayoutEffect(() => {
    const el = svg.current
    if (!el) return
    const g = select(el).select('g')
    const s = select<SVGSVGElement, unknown>(el)
    s.call(
      lens.on('zoom', ({ transform }: { transform: typeof zoomIdentity }) => {
        g.attr('transform', transform.toString())
        el.dispatchEvent(new Event('lens'))
      }),
    )
    return () => {
      s.interrupt().on('.zoom', null)
    }
  }, [lens])
  function move(k: number) {
    if (svg.current)
      select<SVGSVGElement, unknown>(svg.current)
        .transition()
        .duration(still ? 0 : 350)
        .call(lens.scaleBy.bind(lens), k)
  }
  useLayoutEffect(() => {
    if (!svg.current) return
    // Start the new centre at the selected person's previous screen position.
    const from = previous.current.find((point) => point.p.id === current.id)
    previous.current = points
    if (!still && from && from.r > 0) {
      const camera = zoomTransform(svg.current)
      const [x, y] = camera.apply([from.x, from.y])
      const view = select<SVGSVGElement, unknown>(svg.current)
      view.interrupt().call(lens.transform.bind(lens), zoomIdentity.translate(x, y).scale(camera.k))
    }
    const target = zoomIdentity.scale(Math.max(0.7, fit))
    select<SVGSVGElement, unknown>(svg.current)
      .transition()
      .duration(still ? 0 : 420)
      .call(lens.transform.bind(lens), target)
  }, [current, lens, still, fit, points])
  function home() {
    if (svg.current)
      select<SVGSVGElement, unknown>(svg.current)
        .transition()
        .duration(still ? 0 : 520)
        .call(lens.transform.bind(lens), zoomIdentity.scale(fit))
  }
  return { svg, move, home, size }
}
export function MapView({ graph, current, pick }: { graph: Graph; current: Node; pick: (id: string) => void }) {
  const network = useMemo(() => layout(graph, current), [graph, current])
  const { points, links } = network
  const { svg, move, home, size } = useCamera(current, points)
  const scene = useContext(SceneContext)
  useLayoutEffect(() => {
    const el = svg.current
    if (el) return scene.bind(network, el)
  }, [scene, network, svg])

  return (
    <div className="canvas">
      <svg
        ref={svg}
        viewBox={size.w ? [-size.w / 2, -size.h / 2, size.w, size.h].join(' ') : undefined}
        aria-label="Відстань від обраної людини"
      >
        <g>
          {links.map(({ source, target, partner }) => (
            <path
              key={JSON.stringify([source.p.id, target.p.id, partner])}
              d={curve({ source, target }) ?? ''}
              stroke={partner ? '#a3442c' : '#967d69'}
              strokeDasharray={partner ? '6 4' : undefined}
              fill="none"
              strokeWidth="1.35"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {points.map(({ p, x, y }) => (
            <foreignObject key={p.id} x={x - 68} y={y - 38} width="136" height="106">
              <button
                title={p.display_name}
                aria-label={p.display_name}
                aria-pressed={p === current}
                onClick={() => {
                  pick(p.id)
                }}
              >
                <span aria-hidden>
                  {p.display_name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((word) => word[0])
                    .join('')}
                </span>
                <b>{p.display_name}</b>
              </button>
            </foreignObject>
          ))}
        </g>
      </svg>
      <Controls move={move} home={home} count={points.length} />
    </div>
  )
}

function Controls({ move, home, count }: { move: (k: number) => void; home: () => void; count: number }) {
  return (
    <div>
      <button
        aria-label="Збільшити"
        onClick={() => {
          move(1.5)
        }}
      >
        +
      </button>
      <button
        aria-label="Зменшити"
        onClick={() => {
          move(0.67)
        }}
      >
        −
      </button>
      <button onClick={home}>Вмістити</button>
      <small>У гілці · {count}</small>
    </div>
  )
}

