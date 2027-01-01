import { useMemo } from 'react'
import { Act } from './Act'
import { chronicle } from './chapters'
import { Gallery } from './Gallery'
import { NewEvent } from './NewEvent'
import { usePage, useSection, type Page } from './page'
import { Passage, Proofs } from './Moment'
import { openAt } from './readings'
import { partnerIn } from './record'
import { notesFor } from './region'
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
function useStory({ record }: Page) {
  return useMemo(() => {
    const { events, files, refs } = record
    const places = new Map(events.map(({ id, place }) => [id, place]))
    const told = chronicle(events, files, (id) => refs.some((row) => row.event_id === id))
    return { ...told, note: notesFor(told.chapters.map(({ key, year }) => ({ key, year, place: places.get(key) })), record.stories), open: openAt(told.chapters.map(({ key }) => key), refs) }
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
