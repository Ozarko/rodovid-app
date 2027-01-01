import { Link } from '@tanstack/react-router'
import { Awaited } from '../outage/Outage'
import { Atlas } from './Atlas'
import { useLand } from './land'
import { Notice } from './Notice'
import { Return } from './Return'
import { Smooth } from './Smooth'
import './story.css'
import './house.css'

/** Every village and town of the family, on the maps of the whole land and by name. */
export function Villages() {
  const { data: land, isError } = useLand()
  if (!land) return <Awaited failed={isError}>Завантаження…</Awaited>
  if (!land.settlements.size) return <Notice title="Місць ще немає">Карти роду ще не додано.</Notice>
  return (
    <article className="story dwelling village" data-frame>
      <Smooth />
      <Return otherwise="До дерева" />
      <header>
        <h1>Місця роду</h1>
      </header>
      <section className="wide" data-divide>
        <h2>Села й міста</h2>
        <ul className="towns">
          {[...land.settlements.values()].map(({ name, title }) => (
            <li key={name}>
              <Link to="/ui/village/$village" params={{ village: name }}>
                {name}
              </Link>
              {title && <small>{title}</small>}
            </li>
          ))}
        </ul>
      </section>
      {land.overview.map((map) => (
        <section key={map.id} className="wide" data-divide>
          <h2>{map.title}</h2>
          <Atlas map={map} />
        </section>
      ))}
    </article>
  )
}
