import { memo, type CSSProperties } from 'react'
import { stitch, type Stitches } from './stitch'
import { useTradition } from './tradition'

function Paths({ rows }: { rows: Stitches[] }) {
  return rows.map(({ color, ring, width, d }) => (
    <path
      key={[color, ring, width].join()}
      d={d}
      stroke={color}
      strokeWidth={width}
      style={{ '--ring': ring } as CSSProperties}
    />
  ))
}
/** The stitched sign of one person. `sew` plays the stitches from the centre out. */
export const Motif = memo(function Motif({ id, sew = false }: { id: string; sew?: boolean }) {
  const tradition = useTradition(id)
  return (
    <svg
      key={sew ? tradition : 'still'}
      aria-hidden
      className="motif"
      data-sew={sew || undefined}
      viewBox="-8.6 -8.6 17.2 17.2"
      fill="none"
      strokeLinecap="round"
    >
      <Paths rows={stitch(id, tradition)} />
    </svg>
  )
})
