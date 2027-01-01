import { Fragment } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { nameOf } from './chapters'
import { useDwelling } from './dwellers'
import type { Deed, Dwelling } from './dwelling'
import type { Graph } from './graph'
import { useLand } from './land'
import { Proofs, type Citation } from './Moment'
import { Awaited } from '../outage/Outage'
import { Notice } from './Notice'
import { Return } from './Return'
import { Smooth } from './Smooth'
import { villageName } from './villages'
import './story.css'
import './house.css'

type Told = Deed<Citation>

export function House() {
  const { village, number } = useParams({ from: '/ui/house/$village/$number' })
  const { graph, dwelling, failed } = useDwelling(village, number)
  if (!graph || !dwelling) return <Awaited failed={failed}>Завантаження…</Awaited>
  if (!dwelling.sure.length && !dwelling.unsure.length)
    return <Notice title="Такої хати немає">У прочитаних записах цього села її номера не знайшлося.</Notice>
  return <Dwelt key={`${village} ${number}`} {...{ graph, dwelling, village, number }} />
}
interface DweltProps {
  graph: Graph
  dwelling: Dwelling<Citation>
  village: string
  number: string
}
function Dwelt({ graph, dwelling: { sure, unsure, elsewhere }, village, number }: DweltProps) {
  return (
    <article className="story dwelling" data-frame>
      <Smooth />
      <Return otherwise="До дерева" />
      <header>
        <h1>Хата {number}</h1>
        <Where village={village} />
        <Foreword deeds={sure} />
      </header>
      <Deeds deeds={sure} graph={graph} village={village} />
      {unsure.length > 0 && (
        <section className="wide" data-divide>
          <h2>Можливо, ця хата</h2>
          <p>Ці записи називають номер {number}, але з них не видно напевне, у котрому селі стояла хата або хто в ній жив.</p>
        </section>
      )}
      <Deeds deeds={unsure} graph={graph} />
      {elsewhere.length > 0 && (
        <section className="wide" data-divide>
          <h2>Той самий номер в інших селах</h2>
          <p className="names">
            {elsewhere.map((other) => (
              <Link key={other} to="/ui/house/$village/$number" params={{ village: other, number }}>
                {other}
              </Link>
            ))}
          </p>
        </section>
      )}
    </article>
  )
}
/** The village leads to its page, where there is one. */
function Where({ village }: { village: string }) {
  const settlements = useLand().data?.settlements.values() ?? []
  const settlement = [...settlements].find((one) => villageName(one) === village)
  return (
    <p className="where">
      {settlement ? (
        <Link to="/ui/village/$village" params={{ village: settlement.name }}>
          {village}
        </Link>
      ) : (
        village
      )}
    </p>
  )
}
/** How long the records know the number, and how far to trust that it was one and the same house. */
function Foreword({ deeds }: { deeds: Told[] }) {
  const years = deeds.flatMap(({ year }) => /\d{4}/.exec(year ?? '')?.[0] ?? [])
  const [first, last] = [years[0], years.at(-1)]
  if (!first || first === last) return null
  return (
    <p>
      У записах від {first} до {last} року. Номери хат могли змінюватися, тож у різні роки це могли бути різні будівлі.
    </p>
  )
}
const decade = (deed: Told | undefined) => deed?.year?.slice(0, -1)
interface DeedsProps {
  deeds: Told[]
  graph: Graph
  /** Known for sure, so another house of the record stood there too. */
  village?: string
}
/** A thread parts the decades, and the years run down beside the events. */
function Deeds({ deeds, graph, village }: DeedsProps) {
  return deeds.map((deed, i) => (
    <section key={deed.key} className="passage" data-divide={decade(deed) === decade(deeds[i - 1]) && i > 0 ? undefined : true}>
      <p className="when">{deed.year ?? <span>Без дати</span>}</p>
      <div>
        <h3>{deed.event ? nameOf({ title: null, ...deed.event }) : 'Запис'}</h3>
        <People deed={deed} graph={graph} />
        {deed.date !== deed.year && <p>{deed.date}</p>}
        <Others {...{ deed, village }} />
        {deed.blurred && <p>Номер хати читається непевно.</p>}
        <Record deed={deed} />
      </div>
    </section>
  ))
}
/** Nobody of the tree answers for a record without an event, so its own words stand open. */
function Record({ deed: { event, lines } }: { deed: Told }) {
  const rows = together(lines)
  return <Proofs rows={rows} {...(!event && { open: new Set(rows.map(({ id }) => id)) })} />
}
function People({ deed: { event, people }, graph }: { deed: Told; graph: Graph }) {
  const known = people.flatMap((id) => graph.get(id) ?? [])
  if (!known.length) return null
  return (
    <>
      {!event && <p>У дереві цей запис стоїть біля:</p>}
      <p className="names">
        {known.map(({ id, display_name }) => (
          <Link key={id} to="/ui/person/$id" params={{ id }}>
            {display_name}
          </Link>
        ))}
      </p>
    </>
  )
}
function Others({ deed: { others }, village }: { deed: Told; village: string | undefined }) {
  if (!others.length) return null
  return (
    <p>
      {others.length > 1 ? 'Запис називає ще хати ' : 'Запис називає ще хату '}
      {others.map((number, i) => (
        <Fragment key={number}>
          {i > 0 && ', '}
          {village ? (
            <Link to="/ui/house/$village/$number" params={{ village, number }}>
              {number}
            </Link>
          ) : (
            number
          )}
        </Fragment>
      ))}
      .
    </p>
  )
}
/** A record is cited at the birth and at the baptism, but it is read once. Two readings of one page stand under it together. */
function together(lines: Citation[]) {
  const trust = ['yes', 'partly', 'unsure', 'no']
  const told = new Set<string>()
  const pages = new Map<string, Citation>()
  const rankOf = (line: Citation) => trust.indexOf(line.citation_readings[0]?.fits ?? '')
  for (const line of [...lines].sort((a, b) => rankOf(a) - rankOf(b))) {
    const fresh = line.citation_readings.filter(({ readings }) => !told.has(readings.id))
    if (!fresh.length) continue
    for (const { readings } of fresh) told.add(readings.id)
    const place = [line.source_id, line.page, line.source_text].join()
    const known = pages.get(place)
    pages.set(place, { ...(known ?? line), citation_readings: [...(known?.citation_readings ?? []), ...fresh] })
  }
  return [...pages.values()]
}
