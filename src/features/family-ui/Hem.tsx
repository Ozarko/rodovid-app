import { useLayoutEffect, useRef, useState } from 'react'
import { hem } from './cordage'
import './hem.css'

/** The cord that frames a page also frames a sheet that lies over it. */
export function Hem() {
  const svg = useRef<SVGSVGElement>(null)
  const [strands, lay] = useState<string[]>([])
  useLayoutEffect(() => {
    const sheet = svg.current
    if (!sheet) return
    const measure = () => {
      lay(hem(sheet.clientWidth, sheet.clientHeight, 9, 22))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(sheet)
    return () => {
      watch.disconnect()
    }
  }, [])
  return (
    <svg ref={svg} aria-hidden className="twine" fill="none">
      {strands.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  )
}
