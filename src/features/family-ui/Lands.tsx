import { Link } from '@tanstack/react-router'
import type { Happening } from './chapters'
import { useLand } from './land'
import { useLinks } from './links'
import { homesIn, settledAt, type Land, type Settlement } from './villages'
import './land.css'

/** Villages of this life that have a page, in the order the person came to them. */
function villagesOf(land: Land, events: Happening[], person: string) {
  const met = events.flatMap(({ place }) => settledAt(land, place) ?? [])
  const homes = [...land.settlements.values()].filter((one) => homesIn(land, one, person).length > 0)
  return [...new Set([...met, ...homes])]
}
function Town({ land, town, person, src }: { land: Land; town: Settlement; person: string; src: string | undefined }) {
  const { name, map } = town
  return (
    <li>
      <Link to="/ui/village/$village" params={{ village: name }}>
        {map && <img src={src} alt="" loading="lazy" draggable={false} />}
        <span>
          <strong>{name}</strong>
          <small>{map?.old_path ? 'карта тоді й тепер' : map ? 'карта' : 'про це місце'}</small>
        </span>
      </Link>
      {homesIn(land, town, person).map(({ id, title, house }) => (
        <Link key={id} to="/ui/village/$village" params={{ village: name }} hash={id} className="spot-link">
          {house === null ? title : `Хата ${String(house)}`}
        </Link>
      ))}
    </li>
  )
}
/** The land where the person lived. From here one goes to the village and to everybody who lived there. */
export function Lands({ events, person }: { events: Happening[]; person: string }) {
  const { data: land } = useLand()
  const towns = land ? villagesOf(land, events, person) : []
  const pathOf = ({ map }: Settlement) => map?.old_path ?? map?.now_path ?? ''
  const links = useLinks([...new Set(towns.map(pathOf).filter(Boolean))])
  if (!land || !towns.length) return null
  return (
    <ul className="lands">
      {towns.map((town) => (
        <Town key={town.name} {...{ land, town, person, src: links?.get(pathOf(town)) }} />
      ))}
    </ul>
  )
}
