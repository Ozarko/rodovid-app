import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { getBrowserClient } from '../auth/browser-client'
import { Failed } from '../outage/Failed'
import { useGraph } from './data'
import { pages, type Graph, type Node } from './graph'
import { useExtras } from './known'
import { Linked } from './Linked'
import { useLife } from './lives'
import { useMember } from './member'
import type { Proposal } from './proposal'
import { closeTo, findingsOf, type Finding, type Ground } from './trial'

/** What the archive holds about the person right now, and the dates of the closest people. */
async function groundOf(graph: Graph, person: Node, signal: AbortSignal) {
  const db = getBrowserClient()
  const { people, families } = closeTo(graph, person)
  const events = (owner: 'person_id' | 'family_id', ids: string[]) =>
    pages((a, b) =>
      db
        .from('events')
        .select('id,kind,person_id,family_id,date_text,place,notes')
        .in(owner, ids)
        .order('id')
        .range(a, b)
        .abortSignal(signal),
    )
  const [about, own, shared, addresses] = await Promise.all([
    db.from('people').select('display_name,notes').eq('id', person.id).abortSignal(signal).single(),
    events('person_id', people),
    families.length ? events('family_id', families) : [],
    pages((a, b) =>
      db.from('person_addresses').select('id,address,from_date,to_date').eq('person_id', person.id).order('id').range(a, b).abortSignal(signal),
    ),
  ])
  if (about.error) throw new Error('Read failed', { cause: about.error })
  const told = [...own, ...shared]
  const theirs = told.filter((one) => one.person_id === person.id || one.family_id).map(({ id }) => id)
  const mentions = theirs.length
    ? await pages((a, b) =>
        db
          .from('citations')
          .select('person_id,event_id,page,source_text,sources(title)')
          .in('event_id', theirs)
          .order('id')
          .range(a, b)
          .abortSignal(signal),
      )
    : []
  return { about: about.data, events: told, addresses, mentions }
}
const words: Record<Finding['tone'], string> = { stop: 'Схвалити не вийде.', look: 'Перевірте.', good: 'Добре.' }

/** A change is first tried on a copy of the closest family, and whoever decides reads what came of it. */
export function Check({ person: id, proposal }: { person: string | null; proposal: Proposal }) {
  const graph = useGraph().data
  const person = graph?.get(id ?? '')
  const tried = proposal.kind === 'edit' || proposal.kind === 'relative'
  return graph && person && tried ? <Tried graph={graph} person={person} proposal={proposal} /> : null
}
function Tried({ graph, person, proposal }: { graph: Graph; person: Node; proposal: Proposal }) {
  const { userId } = useMember()
  const title = useId()
  const life = useLife()
  const extras = useExtras()
  const { data, isError } = useQuery({
    queryKey: ['ground', userId, person.id, closeTo(graph, person)],
    // A decision needs the record as it is, not as it was an hour ago.
    staleTime: 0,
    retry: false,
    queryFn: ({ signal }) => groundOf(graph, person, signal),
  })
  if (isError || extras.isError) return <Failed>Не вдалося звірити правку з деревом. Оновіть сторінку, перш ніж вирішувати.</Failed>
  if (!data || !extras.data) return <p className="meta">Звіряємо з деревом…</p>
  const { hidden, details } = extras.data
  const ground: Ground = {
    ...{ ...data, graph, person },
    events: data.events
      .filter((one) => !hidden.event.has(one.id))
      .map((one) => ({ ...one, title: null, region: null, ...details.get(one.id) })),
    addresses: data.addresses.filter((one) => !hidden.address.has(one.id)),
  }
  const found = findingsOf(proposal, ground, (one) => life(one).years)
  return (
    <section className="check" aria-labelledby={title}>
      <h4 id={title}>Звірка з деревом</h4>
      {found.length ? (
        <ul>
          {found.map(({ tone, say }) => (
            <li key={say} data-tone={tone}>
              <strong>{words[tone]}</strong> <Linked text={say} />
            </li>
          ))}
        </ul>
      ) : (
        <p>Суперечностей із датами, ріднею та джерелами не знайдено.</p>
      )}
    </section>
  )
}
