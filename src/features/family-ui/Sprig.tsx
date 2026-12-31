import { Face } from './Face'
import type { Graph, Node } from './graph'
import { housesOf, type Tie } from './houses'
import { useLife } from './lives'
import { Motif } from './Motif'
import { branch } from './cordage'

const size = { width: 400, height: 464 }
const middle = [200, 216] as const
/** Threads to the children begin under the name, so they never cross it. */
const below = [200, 314] as const
interface Spot {
  label: string
  x: number
  y: number
  /** Someone who already stands there. */
  known?: Node | undefined
}
/** Where relatives stand round a person: parents above, children below, the others at the sides. */
function spotsOf(graph: Graph, person: Node, ties: Tie[]): Spot[] {
  const open = new Set(ties.map(({ label }) => label))
  const [home] = housesOf(graph, person).born
  const parents: Spot[] = [
    { label: 'Батько', x: 122, y: 76, known: open.has('Батько') ? undefined : home?.husband },
    { label: 'Мати', x: 278, y: 76, known: open.has('Мати') ? undefined : home?.wife },
  ]
  const [partner] = [...person.partners].flatMap((id) => graph.get(id) ?? [])
  const beside: Omit<Spot, 'x' | 'y'>[] = [
    ...(partner ? [{ label: 'У шлюбі', known: partner }] : []),
    ...['Чоловік', 'Дружина'].filter((label) => open.has(label)).map((label) => ({ label })),
  ]
  const step = 118
  return [
    ...parents,
    { label: 'Брат', x: 48, y: 157 },
    { label: 'Сестра', x: 48, y: 275 },
    ...beside.map((one, i) => ({ ...one, x: 352, y: middle[1] + (i - (beside.length - 1) / 2) * step })),
    { label: 'Син', x: 124, y: 392 },
    { label: 'Донька', x: 276, y: 392 },
  ].filter(({ label, known }: Spot) => known ?? open.has(label))
}
const at = ({ x, y }: Pick<Spot, 'x' | 'y'>) => ({
  left: `${String((x / size.width) * 100)}%`,
  top: `${String((y / size.height) * 100)}%`,
})
interface PlaceProps {
  spot: Spot
  chosen: boolean
  /** The sign that is stitched into the place once it is chosen. */
  motif: string
  choose: (label: string) => void
}
/** A relative who is known, or a place that waits for one. */
function Place({ spot, chosen, motif, choose }: PlaceProps) {
  const life = useLife()
  const { known, label } = spot
  const above = spot.y < 100 || undefined
  if (known)
    return (
      <div className="spot-known" data-above={above} style={at(spot)}>
        <Face id={known.id} photo={life(known.id).photo} past={life(known.id).past} />
        <small>{known.display_name}</small>
      </div>
    )
  return (
    <button
      type="button"
      className="vacant"
      data-above={above}
      style={at(spot)}
      aria-pressed={chosen}
      onClick={() => {
        choose(label)
      }}
    >
      <span>{chosen ? <Motif id={motif} sew /> : <Plus />}</span>
      {label}
    </button>
  )
}
interface SprigProps {
  graph: Graph
  person: Node
  ties: Tie[]
  /** The place that is being filled, by its word. */
  label: string | undefined
  choose: (label: string) => void
}
/** A small tree round one person. Empty places wait on their threads, and pressing one says who the new person is. */
export function Sprig({ graph, person, ties, label, choose }: SprigProps) {
  const life = useLife()
  const { years, past, photo } = life(person.id)
  const spots = spotsOf(graph, person, ties)
  return (
    <div className="sprig" role="group" aria-label={`Ким нова людина доводиться: ${person.display_name}`}>
      <svg
        aria-hidden
        preserveAspectRatio="none"
        viewBox={`0 0 ${String(size.width)} ${String(size.height)}`}
        fill="none"
      >
        {spots.map((spot) => (
          <g
            key={spot.label}
            data-known={spot.known ? true : undefined}
            data-chosen={spot.label === label || undefined}
          >
            {branch(
              spot.y > 350 ? below : middle,
              [spot.x, spot.y],
              spot.x < middle[0] === spot.y < middle[1] ? 14 : -14,
            ).map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        ))}
      </svg>
      <div className="self" style={at({ x: middle[0], y: middle[1] })}>
        <Face id={person.id} photo={photo} past={past} />
        <p>
          <strong>{person.display_name}</strong>
          {years && <small>{years}</small>}
        </p>
      </div>
      {spots.map((spot) => (
        <Place key={spot.label} {...{ spot, choose }} chosen={spot.label === label} motif={person.id + spot.label} />
      ))}
    </div>
  )
}
const Plus = () => (
  <svg aria-hidden viewBox="0 0 24 24" fill="none">
    <path d="M12 5v14M5 12h14" />
  </svg>
)
