import { Link, useParams } from '@tanstack/react-router'
import { Awaited } from '../outage/Outage'
import { Atlas } from './Atlas'
import { useGraph } from './data'
import type { Graph } from './graph'
import { useLand } from './land'
import { Notice } from './Notice'
import { Return } from './Return'
import { Smooth } from './Smooth'
import { Cottage, Folk, Place } from './Sites'
import { villageName, type Settlement } from './villages'
import './story.css'
import './house.css'

/** One village: its land then and now, what stood there, and who of the family lived there. */
export function Village() {
  const { village } = useParams({ from: '/ui/village/$village' })
  const { data: land, isError } = useLand()
  const graph = useGraph()
  if (!land || !graph.data) return <Awaited failed={isError || graph.isError}>Завантаження…</Awaited>
  const settlement = land.settlements.get(village)
  if (!settlement) return <Notice title="Такого місця немає">У дереві про нього ще нічого не записано.</Notice>
  return <Settled key={village} settlement={settlement} numbers={land.numbers} graph={graph.data} />
}
interface SettledProps {
  settlement: Settlement
  /** Houses that the records read so far tell of. Only they have a page. */
  numbers: Set<string>
  graph: Graph
}
function Settled({ settlement, numbers, graph }: SettledProps) {
  const written = villageName(settlement)
  const { name, title, map, marked, whole, others, houses } = settlement
  return (
    <article className="story dwelling village" data-frame>
      <Smooth />
      <Return otherwise="До дерева" />
      <header>
        <h1>{name}</h1>
        {title && <p className="where">{title}</p>}
        {whole.map((spot) => (
          <div key={spot.id}>
            <p>{spot.about}</p>
            <Folk people={spot.people} graph={graph} />
          </div>
        ))}
        <p>
          <Link to="/ui/places">Усі місця роду</Link>
        </p>
      </header>
      {map && (
        <section className="wide" data-divide>
          <h2>{map.old_path ? 'Тоді й тепер' : 'На карті'}</h2>
          <Atlas map={map} />
          <ul className="spots">
            {marked.map(({ mark, spot }) => (
              <Place key={spot.id} {...{ mark, spot, graph }} />
            ))}
          </ul>
        </section>
      )}
      {others.length > 0 && (
        <section className="wide" data-divide>
          <h2>{map ? 'Ще місця' : 'Місця'}</h2>
          <ul className="spots">
            {others.map((spot) => (
              <Place key={spot.id} {...{ spot, graph }} />
            ))}
          </ul>
        </section>
      )}
      {houses.length > 0 && (
        <section className="wide" data-divide>
          <h2>Старі номери хат</h2>
          <p>Карти з номерами дворів не знайдено, тому де саме стояли ці хати, невідомо. Номери взято з метричних книг.</p>
          <ul className="cottages">
            {houses.map((spot) => (
              <Cottage key={spot.id} {...{ spot, graph, village: numbers.has(String(spot.house)) ? written : undefined }} />
            ))}
          </ul>
        </section>
      )}
    </article>
  )
}
