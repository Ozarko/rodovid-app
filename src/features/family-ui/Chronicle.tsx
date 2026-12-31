import { useMemo, useState } from 'react'
import { Act } from './Act'
import { Addresses } from './Addresses'
import { chronicle, founded, kinds } from './chapters'
import { Gallery } from './Gallery'
import type { Graph, Node } from './graph'
import { usePage, useSection, type Page } from './page'
import { EventForm, Passage, Proofs } from './Moment'
import { partnerIn } from './record'
import { notesFor } from './region'
import { Outcome, Waiting } from './Waiting'

interface Choice {
  label: string
  kind: string
  family_id: string | null
}
/** What can still be told about a life. A person is born and dies only once. */
function choicesFor(graph: Graph, person: Node, events: Page['record']['events']): Choice[] {
  const told = new Set(events.map(({ kind, family_id }) => kind + (family_id ?? '')))
  const many = new Set(['RESI', 'EVEN'])
  const weddings = founded(person)
    .filter((family) => !told.has('MARR' + family))
    .map((family_id) => ({
      ...{ kind: 'MARR', family_id },
      label: ['Шлюб', partnerIn(graph, person, family_id)].filter(Boolean).join(': '),
    }))
  const own = ['BIRT', 'CHR', 'DEAT', 'BURI', 'EVEN'].filter((kind) => many.has(kind) || !told.has(kind))
  return [...weddings, ...own.map((kind) => ({ kind, family_id: null, label: kinds[kind] ?? kind }))]
}
function More() {
  const { graph, person, record } = usePage()
  const section = useSection()
  const [choice, choose] = useState<Choice>()
  return (
    <section className="wide" data-divide>
      <h2>Додати подію</h2>
      <p className="fine">Фото додають до події: спершу подія, потім світлини до неї.</p>
      <Waiting
        of={({ proposal, person_id }) =>
          person_id === person.id && proposal.kind === 'edit' && proposal.changes.events.some(({ id }) => !id)
        }
      />
      {section.open && choice ? (
        <>
          <h3>{choice.label}</h3>
          <EventForm key={choice.label} event={choice} name={choice.label} close={section.close} />
        </>
      ) : (
        <div className="actions">
          {choicesFor(graph, person, record.events).map((one) => (
            <Act
              key={one.label}
              sign="add"
              onClick={() => {
                choose(one)
                section.edit()
              }}
            >
              {one.label}
            </Act>
          ))}
        </div>
      )}
      <Outcome section={section} />
    </section>
  )
}
function useStory({ record }: Page) {
  return useMemo(() => {
    const { events, files, refs } = record
    const told = chronicle(events, files, (id) => refs.some((row) => row.event_id === id))
    return { ...told, note: notesFor(told.chapters) }
  }, [record])
}
export function Chronicle() {
  const page = usePage()
  const { chapters, undated, papers, note } = useStory(page)
  const { graph, person, record } = page
  const name = person.display_name
  const loose = record.refs.filter((row) => !row.event_id)
  return (
    <>
      {chapters.map((chapter) => (
        <Passage
          key={chapter.key}
          chapter={chapter}
          partner={partnerIn(graph, person, chapter.family)}
          proofs={record.refs.filter((row) => row.event_id === chapter.key)}
          note={note.get(chapter.key)}
        />
      ))}
      <More />
      <Addresses />
      {undated.length > 0 && (
        <section className="wide" data-divide>
          <h2>Світлини без дати</h2>
          <Gallery name={name} photos={undated} />
        </section>
      )}
      {papers.length > 0 && (
        <section className="wide" data-divide>
          <h2>Документи</h2>
          <Gallery name={name} photos={papers} />
        </section>
      )}
      {loose.length > 0 && (
        <section className="wide" data-divide>
          <h2>Згадки в документах</h2>
          <Proofs rows={loose} />
        </section>
      )}
    </>
  )
}
