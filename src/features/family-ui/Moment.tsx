import type { ReactNode } from 'react'
import { pageOf, titleOf } from './books'
import { nameOf, standing, type Chapter, type Happening } from './chapters'
import { eventFrom, flat, unchanged, without } from './draft'
import { Field } from './Field'
import { Gallery } from './Gallery'
import { Linked } from './Linked'
import { Meanwhile } from './Meanwhile'
import { NewPhoto } from './NewPhoto'
import { unread, usePage, useSection } from './page'
import { inWords, type Proposal } from './proposal'
import type { citations } from './records'
import { SectionForm } from './SectionForm'
import type { Sent } from './send'
import { EditButton, Waiting } from './Waiting'
import { siteOf } from './web'

export type Citation = Awaited<ReturnType<typeof citations>>[number]

/** Where a fact comes from: the book, the page in words and the scan itself. */
export function Proofs({ rows }: { rows: Citation[] }) {
  const known = [...new Map(rows.map((row) => [[row.source_id, row.page, row.source_text].join(), row])).values()]
  if (!known.length) return null
  return (
    <ul className="proofs">
      {known.map((row) => {
        const { text, scan } = pageOf(row.page)
        // A link that somebody of the family brought has no book above it, only its own words.
        const { name, years } = row.sources ? titleOf(row.sources.title) : { name: row.source_text, years: undefined }
        return (
          <li key={row.id}>
            {[name, years].filter(Boolean).join(', ') || 'Джерело без назви'}
            {text && <span>{text}</span>}
            {scan && ' '}
            {scan && (
              <a href={scan} target="_blank" rel="noreferrer">
                {row.sources ? 'На сайті архіву' : `Відкрити на ${siteOf(scan)}`}
              </a>
            )}
            {row.sources && row.source_text && <q>{row.source_text}</q>}
          </li>
        )
      })}
    </ul>
  )
}
type Known = Pick<Happening, 'kind' | 'family_id'> & Partial<Happening>
/** One event open for change, or a new one, which has no id yet. */
export function EventForm({ event, name, close }: { event: Known; name: string; close: (sent?: Sent) => void }) {
  const { person, record } = usePage()
  const known = event.id ? (event as Happening) : undefined
  return (
    <SectionForm
      label={name}
      close={close}
      bare={known && ((evidence) => ({ letter: () => ({ kind: 'edit', person: person.id, changes: { evidence, ...unchanged(known) } }) }))}
      proven={record.passed || event.kind === 'DEAT' || event.kind === 'BURI'}
      read={(read) => {
        const { changes, ...rest } = eventFrom(event, read)
        const parcel = (evidence: string) => ({
          letter: () => ({ kind: 'edit' as const, person: person.id, changes: { evidence, ...changes } }),
        })
        return { ...rest, ...(changes && { changes: parcel }) }
      }}
      removal={
        known && {
          word: 'Видалити подію',
          ask: `Видалити подію «${name}»? Вона зникне зі сторінки, але адміністратор зможе її повернути.`,
          parcel: (evidence) => ({
            letter: () => ({ kind: 'edit', person: person.id, changes: { evidence, ...without(known) } }),
          }),
        }
      }
    >
      {(wrong) => (
        <>
          {event.kind === 'EVEN' && (
            <Field
              name="title"
              most={100}
              label="Що сталося"
              value={event.title}
              hint="Коротко, наприклад «Служба у війську» або «Переїзд до міста»."
              required
            />
          )}
          <Field
            name="date"
            label="Коли"
            value={inWords(event.date_text)}
            hint="Можна лише рік або «близько 1890»."
            wrong={wrong.includes('date') ? unread : undefined}
          />
          <Field name="place" label="Де" value={flat(event.place ?? null)} />
          <Field name="notes" label="Подробиці" value={event.notes} long />
        </>
      )}
    </SectionForm>
  )
}
/** An edit of the event itself, or a picture that waits to stand by it. */
const changesEvent = ({ kind, changes }: Proposal, event: string) =>
  (kind === 'edit' && changes.events.some(({ id }) => id === event)) ||
  (kind === 'photo' && !!changes.path && !!changes.to?.events.includes(event))
interface PassageProps {
  chapter: Chapter
  partner: string | undefined
  proofs: Citation[]
  note: string | undefined
  /** The first event stands right under the button that adds one, with no thread between them. */
  first: boolean
}
interface ToldProps extends Pick<PassageProps, 'chapter' | 'partner' | 'proofs'> {
  /** The pencil beside the name. */
  pencil: ReactNode
}
function Told({ chapter: { name, date, place, notes, photos }, partner, proofs, pencil }: ToldProps) {
  const { person } = usePage()
  const { proof, text } = standing(notes)
  return (
    <>
      <div className="headline">
        <h3>{name}</h3>
        {pencil}
      </div>
      {partner && <p className="with">{partner}</p>}
      <p>{[date, place].filter(Boolean).join(', ')}</p>
      {proof && <p className="with">{proof}</p>}
      {text && (
        <p>
          <Linked text={text} />
        </p>
      )}
      {photos.length > 0 && <Gallery name={person.display_name} photos={photos} />}
      <Proofs rows={proofs} />
    </>
  )
}
type Section = ReturnType<typeof useSection>
/** Two buttons side by side: opening one clears what the other said last. */
const apart = (one: Section, other: Section): Section => ({
  ...one,
  edit: (event) => {
    other.close()
    one.edit(event)
  },
})
/** The event itself, and what can be changed in it. */
function Event({ event, chapter, partner, proofs }: Pick<PassageProps, 'chapter' | 'partner' | 'proofs'> & { event: Happening }) {
  const section = useSection()
  const adding = useSection()
  const { name } = chapter
  const pencil = !adding.open && (
    <EditButton section={apart(section, adding)} what={name}>
      Редагувати
    </EditButton>
  )
  return (
    <>
      {section.open ? (
        <>
          <h3>{nameOf(event)}</h3>
          <EventForm event={event} name={name} close={section.close} />
        </>
      ) : (
        <Told {...{ chapter, partner, proofs, pencil }} />
      )}
      <Waiting of={({ proposal }) => changesEvent(proposal, event.id)} />
      {adding.open && <NewPhoto event={event} close={adding.close} />}
      {!section.open && !adding.open && (
        <EditButton section={apart(adding, section)} what={name} sign="picture">
          Додати фото
        </EditButton>
      )}
    </>
  )
}
/** One step of a life: the year, the event with everything that belongs to it, and the region at that time. */
export function Passage({ note, first, ...told }: PassageProps) {
  const { key, year, region } = told.chapter
  const event = usePage().record.events.find(({ id }) => id === key)
  return (
    <section className="passage" data-divide={first ? undefined : true}>
      <p className="when">{year ?? <span>Без дати</span>}</p>
      <div>{event ? <Event {...told} event={event} /> : <Told {...told} pencil={null} />}</div>
      <Meanwhile own={region} note={note} />
    </section>
  )
}
