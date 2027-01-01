import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { getBrowserClient } from '../auth/browser-client'
import { Unread } from '../outage/Failed'
import { count } from './books'
import { useGraph } from './data'
import { differencesOf, toldOf, type Differing } from './discord'
import type { Hidden } from './extras'
import { pages, type Graph, type Node } from './graph'
import { useMember } from './member'
import { partnerIn } from './record'
import { hiddenOf } from './shared-reads'
import './requests.css'

interface Told {
  person: Node
  words: string
}
/** The records that stand by births, weddings and deaths, with the events they stand by. */
async function recordsOf(away: Promise<Hidden>, signal: AbortSignal) {
  const db = getBrowserClient()
  const [events, rows, hidden] = await Promise.all([
    pages((a, b) =>
      db
        .from('events')
        .select('id,kind,date_text,person_id,family_id')
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    ),
    pages((a, b) =>
      db
        .from('citations')
        .select('id,event_id,person_id,family_id,citation_readings(fits,readings(id,translation,note))')
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    ),
    away,
  ])
  return { events: events.filter(({ id }) => !hidden.event.has(id)), rows }
}
type Records = Awaited<ReturnType<typeof recordsOf>>

function sentence(one: Differing) {
  const { record, claim, other, expected } = toldOf(one)
  return ['У', record, one.year, 'року', claim, other, expected].filter(Boolean).join(' ')
}
function agesApart(graph: Graph, { events, rows }: Records): Told[] {
  return [...graph.values()].flatMap((person) =>
    differencesOf({
      name: person.display_name,
      events: events.filter((one) => one.person_id === person.id || person.founded.has(one.family_id ?? '')),
      rows,
      partner: (family) => partnerIn(graph, person, family),
    }).map((one) => ({ person, words: sentence(one) })),
  )
}
/** What whoever read the records wrote beside them. A record of a couple is told at the page of one of them. */
function remarks(graph: Graph, { events, rows }: Records): Told[] {
  const found = new Map<string, Told>()
  for (const row of rows) {
    const person = ownerOf(graph, events.find(({ id }) => id === row.event_id) ?? row)
    for (const { id, note } of row.citation_readings.map(({ readings }) => readings))
      if (person && note && !found.has(id)) found.set(id, { person, words: note })
  }
  return [...found.values()]
}
function ownerOf(graph: Graph, { person_id, family_id }: { person_id: string | null; family_id: string | null }) {
  if (person_id) return graph.get(person_id)
  return family_id ? [...graph.values()].find((one) => one.founded.has(family_id)) : undefined
}
/** Only of those who have passed away. The archive itself decides who that is, and its silence counts as no. */
async function ofTheDeparted(told: Told[], signal: AbortSignal) {
  const ids = [...new Set(told.map(({ person }) => person.id))]
  const passed = await Promise.all(
    ids.map(async (id) => {
      const { data } = await getBrowserClient().rpc('family_person_passed', { p_person_id: id }).abortSignal(signal)
      return data === true ? [id] : []
    }),
  )
  const known = new Set(passed.flat())
  return told.filter(({ person }) => known.has(person.id))
}
function List({ told }: { told: Told[] }) {
  return (
    <ul>
      {told.map(({ person, words }) => (
        <li key={person.id + words}>
          <Link to="/ui/person/$id" params={{ id: person.id }}>
            {person.display_name}
          </Link>
          <p>{words}</p>
        </li>
      ))}
    </ul>
  )
}
/** Where the records and the tree part. Nothing is corrected here, and nobody is said to be right. */
export function Differences() {
  const { userId } = useMember()
  const { data: graph, dataUpdatedAt } = useGraph()
  const { data, isError } = useQuery({
    // A map cannot be part of a key, so the tree is told apart by when it was read.
    queryKey: ['differences', userId, dataUpdatedAt],
    enabled: !!graph,
    retry: false,
    queryFn: async ({ client, signal }) => {
      if (!graph) return { ages: [], notes: [] }
      const records = await recordsOf(client.query(hiddenOf(userId)), signal)
      const [ages, notes] = await Promise.all([
        ofTheDeparted(agesApart(graph, records), signal),
        ofTheDeparted(remarks(graph, records), signal),
      ])
      return { ages, notes }
    },
  })
  if (!data) return <Unread failed={isError}>Звіряю записи з деревом…</Unread>
  const { ages, notes } = data
  return (
    <section className="apart" data-divide>
      <h2>Розбіжності</h2>
      <p>
        {ages.length
          ? 'Вік у цих записах розходиться з деревом або з іншим записом на три роки чи більше.'
          : 'Вік у записах і в дереві сходиться.'}
      </p>
      <List told={ages} />
      {notes.length > 0 && (
        <details className="decided">
          <summary>{count(notes.length, ['примітка', 'примітки', 'приміток'])} до прочитаних записів</summary>
          <List told={notes} />
        </details>
      )}
    </section>
  )
}
