import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useLayoutEffect, useMemo, useState } from 'react'
import type { Point } from './layout'
import { legible } from './camera'
import { row } from './layout'
import { useLife } from './lives'

export function generationName(generation: number) {
  const up = ['Батьки', 'Діди', 'Прадіди', 'Прапрадіди']
  const down = ['Діти', 'Онуки', 'Правнуки', 'Праправнуки']
  if (!generation) return 'Ровесники'
  const known = (generation < 0 ? up : down)[Math.abs(generation) - 1]
  return known ?? `${String(Math.abs(generation))} покоління ${generation < 0 ? 'до коренів' : 'до крони'}`
}
/** The years this generation was born in, taken only from the records. */
export function spanOf(years: (string | undefined)[]) {
  const born = years.flatMap((text) => (text && !text.startsWith('пом.') ? (/\d{4}/.exec(text)?.[0] ?? []) : [])).sort()
  const [first, last] = [born[0], born.at(-1)]
  return first && last && first !== last ? `${first} – ${last}` : first
}
/** From afar all generations are seen at once. */
const everyone = Infinity
/** Which generation is on screen. It changes as the camera travels along the family. */
export function Era({ points, field }: { points: Point[]; field: React.RefObject<HTMLDivElement | null> }) {
  const [now, turn] = useState<number>(0)
  const life = useLife()
  const still = useReducedMotion()
  const rows = useMemo(() => [...new Set(points.map(({ generation }) => generation))], [points])
  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    const follow = (event: Event) => {
      const { k, y } = (event as CustomEvent<{ k: number; y: number }>).detail
      if (k < legible) {
        turn(everyone)
        return
      }
      const seen = y / k / row
      turn(rows.reduce((best, next) => (Math.abs(next - seen) < Math.abs(best - seen) ? next : best), rows[0] ?? 0))
    }
    el.addEventListener('lens', follow)
    return () => {
      el.removeEventListener('lens', follow)
    }
  }, [field, rows])
  const born = spanOf(
    points.filter(({ generation }) => now === everyone || generation === now).map(({ p }) => life(p.id).years),
  )
  const shift = still ? 0 : 28
  return (
    <div className="era" aria-hidden>
      <AnimatePresence initial={false}>
        <motion.p
          key={now}
          initial={{ opacity: 0, y: shift }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -shift }}
          transition={{ duration: still ? 0 : 0.6, ease: [0.2, 0, 0, 1] }}
        >
          <b>{now === everyone ? 'Уся родина' : generationName(now)}</b>
          {born && <span>{born}</span>}
        </motion.p>
      </AnimatePresence>
    </div>
  )
}
