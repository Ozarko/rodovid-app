import { useMemo, useState } from 'react'
import { Act } from './Act'
import { chronicle, founded, kinds } from './chapters'
import { Choice } from './Choice'
import { Gallery } from './Gallery'
import type { Graph, Node } from './graph'
import { usePage, useSection, type Page } from './page'
import { EventForm, Passage, Proofs } from './Moment'
import { openAt } from './readings'
import { partnerIn } from './record'
import { notesFor } from './region'
import { Outcome, Waiting } from './Waiting'

interface Kind {
  label: string
  kind: string
  family_id: string | null
}
/** What can still be told about a life. A person is born and dies only once. */
function choicesFor(graph: Graph, person: Node, events: Page['record']['events']): Kind[] {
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
/** One button above the events. What happened is chosen after it is pressed. */
function More() {
  const { graph, person, record } = usePage()
  const section = useSection()
  const [label, choose] = useState<string>()
  const choices = choicesFor(graph, person, record.events)
  const choice = choices.find((one) => one.label === label)
  return (
    <section className="wide more" data-divide>
      {section.open ? (
        <>
          <h2>Нова подія</h2>
          <Choice
            name="kind"
            legend="Що сталося?"
            options={choices.map((one) => ({ key: one.label, label: one.label }))}
            value={choice?.label}
            pick={choose}
          />
          {choice ? (
            <EventForm key={choice.label} event={choice} name={choice.label} close={section.close} />
          ) : (
            <Act
              sign="cancel"
              onClick={() => {
                section.close()
              }}
            >
              Скасувати
            </Act>
          )}
        </>
      ) : (
        <Act
          ref={section.button}
          sign="add"
          onClick={(event) => {
            choose(undefined)
            section.edit(event)
          }}
        >
          Додати подію
        </Act>
      )}
      <Waiting
        of={({ proposal, person_id }) =>
          person_id === person.id && proposal.kind === 'edit' && proposal.changes.events.some(({ id }) => !id)
        }
      />
      <Outcome section={section} />
    </section>
  )
}
function useStory({ record }: Page) {
  return useMemo(() => {
    const { events, files, refs } = record
    const told = chronicle(events, files, (id) => refs.some((row) => row.event_id === id))
    return { ...told, note: notesFor(told.chapters), open: openAt(told.chapters.map(({ key }) => key), refs) }
  }, [record])
}
export function Chronicle() {
  const page = usePage()
  const { chapters, undated, papers, note, open } = useStory(page)
  const { graph, person, record } = page
  const name = person.display_name
  const loose = record.refs.filter((row) => !row.event_id)
  return (
    <>
      <More />
      {chapters.map((chapter, i) => (
        <Passage
          key={chapter.key}
          first={i === 0}
          chapter={chapter}
          partner={partnerIn(graph, person, chapter.family)}
          proofs={record.refs.filter((row) => row.event_id === chapter.key)}
          note={note.get(chapter.key)}
          open={open}
        />
      ))}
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
