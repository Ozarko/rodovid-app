import { useMemo } from 'react'
import { Act } from './Act'
import { chronicle, type Chapter } from './chapters'
import { differencesOf } from './discord'
import { doorsOf } from './dwelling'
import { Gallery } from './Gallery'
import { NewEvent } from './NewEvent'
import { Doors, usePage, useSection, type Page } from './page'
import { Passage, Proofs } from './Moment'
import { openAt } from './readings'
import { partnerIn } from './record'
import { notesFor } from './region'
import { sharedIn, type Shared } from './shared'
import { Together } from './Together'
import { Outcome, Waiting } from './Waiting'

/** One button above the events. It opens a sheet at once, and the page behind stays as it was. */
function More() {
  const { person } = usePage()
  const section = useSection()
  return (
    <section className="wide more" data-divide>
      <Act
        ref={section.button}
        sign="add"
        onClick={() => {
          section.edit()
        }}
      >
        Додати подію
      </Act>
      {section.open && <NewEvent close={section.close} />}
      <Waiting
        of={({ proposal, person_id }) =>
          person_id === person.id && proposal.kind === 'edit' && proposal.changes.events.some(({ id }) => !id)
        }
      />
      <Outcome section={section} />
    </section>
  )
}
type Step = { chapter: Chapter } | { shared: Shared[] }
/** One's own events, and between them whatever the family lived through together. What follows one another stands together. */
function along(chapters: Chapter[], shared: Shared[]) {
  const all = [...chapters.map((chapter) => ({ chapter, order: chapter.order })), ...shared.map((one) => ({ one, order: one.order }))]
  const steps: Step[] = []
  for (const next of all.sort((a, b) => a.order - b.order)) {
    const last = steps.at(-1)
    if ('chapter' in next) steps.push({ chapter: next.chapter })
    else if (last && 'shared' in last) last.shared.push(next.one)
    else steps.push({ shared: [next.one] })
  }
  return steps
}
/** What the records tell otherwise is shown only of somebody who has passed away. */
const differing = ({ graph, person, record: { events, refs, passed } }: Page) =>
  passed
    ? differencesOf({ name: person.display_name, events, rows: refs, partner: (family) => partnerIn(graph, person, family) })
    : []
function useStory({ graph, person, record }: Page) {
  return useMemo(() => {
    const { events, files, refs, theirs, passed } = record
    const places = new Map(events.map(({ id, place }) => [id, place]))
    const told = chronicle(events, files, (id) => refs.some((row) => row.event_id === id))
    const steps = along(told.chapters, sharedIn({ graph, person, own: events, theirs, passed }))
    return { ...told, steps, doors: doorsOf(events, refs), differs: differing({ graph, person, record }), note: notesFor(told.chapters.map(({ key, year }) => ({ key, year, place: places.get(key) })), record.stories), open: openAt(told.chapters.map(({ key }) => key), refs) }
  }, [graph, person, record])
}
export function Chronicle() {
  const page = usePage()
  const { steps, undated, papers, note, open, doors, differs } = useStory(page)
  const { graph, person, record } = page
  const name = person.display_name
  const loose = record.refs.filter((row) => !row.event_id)
  return (
    <Doors value={doors}>
      <More />
      {steps.map((step, i) =>
        'chapter' in step ? (
          <Passage
            key={step.chapter.key}
            first={i === 0}
            chapter={step.chapter}
            partner={partnerIn(graph, person, step.chapter.family)}
            proofs={record.refs.filter((row) => row.event_id === step.chapter.key)}
            note={note.get(step.chapter.key)}
            open={open}
            differs={differs.filter(({ event }) => event === step.chapter.key)}
          />
        ) : (
          <Together key={step.shared[0]?.key} first={i === 0} shared={step.shared} />
        ),
      )}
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
    </Doors>
  )
}
