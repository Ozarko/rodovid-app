import { Link, useLocation } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import type { Graph } from './graph'
import { Linked } from './Linked'
import { openMap, trustIn, type Dweller, type Spot } from './villages'

/** A point that the address names is opened and brought into sight. */
function useAsked(id: string) {
  const asked = useLocation({ select: ({ hash }) => hash === id })
  const place = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (asked) place.current?.scrollIntoView({ block: 'center' })
  }, [asked])
  return { asked, place }
}
const unsure: Record<string, string> = { likely: 'ймовірно', family: 'зі слів родини' }
export function Folk({ people, graph }: { people: Dweller[]; graph: Graph }) {
  const known = people.flatMap((one) => {
    const person = graph.get(one.person_id)
    return person ? [{ ...one, name: person.display_name }] : []
  })
  if (!known.length) return null
  const list = (
    <ul className="folk">
      {known.map(({ person_id, name, years, doings, certainty }) => (
        <li key={person_id}>
          <Link to="/ui/person/$id" params={{ id: person_id }}>
            {name}
          </Link>{' '}
          <small>{[doings.join(', '), years, unsure[certainty]].filter(Boolean).join(', ')}</small>
        </li>
      ))}
    </ul>
  )
  if (known.length < 7) return list
  return (
    <details>
      <summary>Люди: {known.length}</summary>
      {list}
    </details>
  )
}
/** Where the knowledge comes from. It opens at a touch, so the page stays light. */
function Grounds({ spot }: { spot: Spot }) {
  const { source, note, links } = spot
  const map = openMap(spot)
  return (
    <details>
      <summary>Звідки це відомо</summary>
      {note && <p>{note}</p>}
      {source && <p>{source}</p>}
      {links.map((link) => (
        <p key={link}>
          <Linked text={link} />
        </p>
      ))}
      {map && (
        <p>
          <a href={map} target="_blank" rel="noreferrer">
            Показати на OpenStreetMap
          </a>
        </p>
      )}
    </details>
  )
}
/** One place of the village: its number on the map, what was there, and who of the family knew it. */
export function Place({ spot, mark, graph }: { spot: Spot; mark?: number; graph: Graph }) {
  const { place } = useAsked(spot.id)
  return (
    <li id={spot.id} ref={place} className="spot">
      <span className="mark" data-precision={spot.precision_kind}>
        {mark}
      </span>
      <div>
        <h3>{spot.title}</h3>
        {spot.about && <p>{spot.about}</p>}
        <p className="with">{[trustIn(spot), spot.years].filter(Boolean).join('; ')}</p>
        <Folk people={spot.people} graph={graph} />
        <Grounds spot={spot} />
      </div>
    </li>
  )
}
const surname = (name: string) => name.trim().split(/\s+/).at(-1) ?? name
/** A house that only its number is known of. Its page is offered where the records tell of it. */
export function Cottage({ spot, graph, village }: { spot: Spot; graph: Graph; village: string | undefined }) {
  const { asked, place } = useAsked(spot.id)
  const names = [...new Set(spot.people.flatMap(({ person_id }) => surname(graph.get(person_id)?.display_name ?? '') || []))]
  const some = names.slice(0, 3).join(', ')
  const number = String(spot.house)
  return (
    <li id={spot.id} ref={place}>
      <details open={asked || undefined}>
        <summary>
          <strong>{number}</strong>
          <span>
            {names.length > 3 ? `${some} та інші` : some}
            {spot.years && <small>{spot.years}</small>}
          </span>
        </summary>
        <Folk people={spot.people} graph={graph} />
        {spot.about && spot.proof !== 'document' && <p>{spot.about}</p>}
        {spot.note && <p>{spot.note}</p>}
        <p className="with">{spot.source}</p>
        {village && (
          <Link to="/ui/house/$village/$number" params={{ village, number }}>
            Сторінка хати
          </Link>
        )}
      </details>
    </li>
  )
}
