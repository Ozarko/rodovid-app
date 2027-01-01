import { useState, type ReactNode } from 'react'
import { pageOf, titleOf } from './books'
import { nameOf, standing, type Chapter, type Happening } from './chapters'
import { Differs } from './Differs'
import type { Differing } from './discord'
import { eventFrom, flat, named, pictured, unchanged, without } from './draft'
import { EventPicture } from './EventPicture'
import { Field } from './Field'
import { Gallery } from './Gallery'
import { Linked } from './Linked'
import { Meanwhile } from './Meanwhile'
import { NewPhoto } from './NewPhoto'
import { unread, usePage, useSection } from './page'
import { inWords, type Proposal } from './proposal'
import { Folded, Original, Record } from './Reading'
import type { Note } from './region'
import type { profile } from './records'
import { SectionForm } from './SectionForm'
import type { Sent } from './send'
import { EditButton, Waiting } from './Waiting'
import { siteOf } from './web'

export type Citation = Awaited<ReturnType<typeof profile>>['refs'][number]

/** The book, the page in words and the scan itself. */
function Place({ row }: { row: Citation }) {
  const { text, scan } = pageOf(row.page)
  // A link that somebody of the family brought has no book above it, only its own words.
  const { name, years } = row.sources ? titleOf(row.sources.title) : { name: row.source_text, years: undefined }
  return (
    <>
      {[name, years].filter(Boolean).join(', ') || 'Джерело без назви'}
      {text && <span>{text}</span>}
      {scan && ' '}
      {scan && (
        <a href={scan} target="_blank" rel="noreferrer">
          {row.sources ? 'На сайті архіву' : `Відкрити на ${siteOf(scan)}`}
        </a>
      )}
      {row.sources && row.source_text && <q>{row.source_text}</q>}
    </>
  )
}
/** Where a fact comes from: what the record says, and where it stands. */
export function Proofs({ rows, open }: { rows: Citation[]; open?: Set<string> }) {
  const known = new Map<string, Citation>()
  for (const row of rows) {
    const place = [row.source_id, row.page, row.source_text].join()
    // The one that is told in full stands for the others.
    if (!known.has(place) || open?.has(row.id)) known.set(place, row)
  }
  if (!known.size) return null
  return (
    <ul className="proofs">
      {[...known.values()].map((row) => {
        const said = row.citation_readings.map(({ fits, readings }) => ({ fits, reading: readings }))
        const told = open?.has(row.id)
        return (
          <li key={row.id} tabIndex={-1} data-readings={said.map(({ reading }) => reading.id).join(' ')} data-told={told ? '' : undefined}>
            {told && said.map((one) => <Record key={one.reading.id} {...one} />)}
            <Place row={row} />
            {said.map((one) => (told ? <Original key={one.reading.id} {...one} /> : <Folded key={one.reading.id} {...one} />))}
          </li>
        )
      })}
    </ul>
  )
}
type Known = Pick<Happening, 'kind' | 'family_id'> & Partial<Happening>
const dateless = 'Для світлини потрібен хоча б рік.'
const amiss: Record<string, string> = {
  ...{ date: unread, year: dateless },
  bare: 'Напишіть, коли або де це було, чи додайте подробиці.',
}
const Title = (words: { label: string; value: string | null | undefined }) => (
  <Field name="title" most={100} hint="Коротко, наприклад «Гра в сільському хорі»." {...words} required />
)
/** One event open for change, or a new one, which has no id yet. */
interface EventFormProps {
  event: Known
  name: string
  hint?: string | undefined
  close: (sent?: Sent) => void
}
export function EventForm({ event, name, hint, close }: EventFormProps) {
  const { person, record } = usePage()
  const known = event.id ? (event as Happening) : undefined
  const [file, choose] = useState<File>()
  return (
    <SectionForm
      label={name}
      close={close}
      bare={known && ((evidence) => ({ letter: () => ({ kind: 'edit', person: person.id, changes: { evidence, ...unchanged(known) } }) }))}
      proven={record.passed || event.kind === 'DEAT' || event.kind === 'BURI'}
      read={(read) => {
        const { changes, ...rest } = pictured(eventFrom(event, read), file && (read('picture').trim() || read('title').trim() || name))
        const parcel = (evidence: string) => ({
          files: file ? [file] : [],
          letter: ([path = '']: string[]) => ({
            ...{ kind: 'edit' as const, person: person.id },
            changes: { evidence, ...changes?.(path) },
          }),
        })
        return { ...rest, ...(changes && { changes: parcel }) }
      }}
      after={!known && <EventPicture file={file} choose={choose} />}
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
          {event.kind === 'EVEN' && !named(event) && (
            <Title key={event.title} value={event.title} label={known ? 'Що сталося' : 'Назва події'} />
          )}
          <div data-event>
            <Field
              name="date"
              label="Коли"
              value={inWords(event.date_text)}
              hint={file ? dateless : 'Можна лише рік або «близько 1890».'}
              wrong={wrong.map((key) => amiss[key]).find(Boolean)}
            />
            <Field name="place" label="Де" value={flat(event.place ?? null)} />
          </div>
          <Field name="notes" label="Подробиці" value={event.notes} hint={hint} long />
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
  /** The citations whose records are told here in full. */
  open: Set<string>
  differs: Differing[]
  note: Note | undefined
  /** The first event stands right under the button that adds one, with no thread between them. */
  first: boolean
}
interface ToldProps extends Pick<PassageProps, 'chapter' | 'partner' | 'proofs' | 'open' | 'differs'> {
  /** The pencil beside the name. */
  pencil: ReactNode
}
function Told({ chapter: { name, date, place, notes, photos }, partner, proofs, open, differs, pencil }: ToldProps) {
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
      <Differs all={differs} />
      {text && (
        <p>
          <Linked text={text} />
        </p>
      )}
      {photos.length > 0 && <Gallery name={person.display_name} photos={photos} />}
      <Proofs rows={proofs} open={open} />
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
function Event({ event, ...told }: Omit<ToldProps, 'pencil'> & { event: Happening }) {
  const section = useSection()
  const adding = useSection()
  const { name } = told.chapter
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
        <Told {...told} pencil={pencil} />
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
