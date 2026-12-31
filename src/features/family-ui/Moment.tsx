import { pageOf, titleOf } from './books'
import { nameOf, standing, type Chapter, type Happening } from './chapters'
import { eventFrom, flat, without } from './draft'
import { Field } from './Field'
import { Gallery } from './Gallery'
import { NewPhoto } from './NewPhoto'
import { unread, usePage, useSection } from './page'
import { inWords, type Proposal } from './proposal'
import type { citations } from './records'
import { source } from './region'
import { SectionForm } from './SectionForm'
import type { Sent } from './send'
import { EditButton, Waiting } from './Waiting'

export type Citation = Awaited<ReturnType<typeof citations>>[number]

/** Where a fact comes from: the book, the page in words and the scan itself. */
export function Proofs({ rows }: { rows: Citation[] }) {
  const known = [...new Map(rows.map((row) => [[row.source_id, row.page, row.source_text].join(), row])).values()]
  if (!known.length) return null
  return (
    <ul className="proofs">
      {known.map((row) => {
        const { text, scan } = pageOf(row.page)
        const { name, years } = titleOf(row.sources?.title ?? 'Джерело без назви')
        return (
          <li key={row.id}>
            {[name, years].filter(Boolean).join(', ')}
            {text && <span>{text}</span>}
            {scan && (
              <a href={scan} target="_blank" rel="noreferrer">
                На сайті архіву
              </a>
            )}
            {row.source_text && <q>{row.source_text}</q>}
          </li>
        )
      })}
    </ul>
  )
}
type Known = Pick<Happening, 'kind' | 'family_id'> & Partial<Happening>
/** One event open for change, or a new one, which has no id yet. */
export function EventForm({ event, name, close }: { event: Known; name: string; close: (sent?: Sent) => void }) {
  const { person } = usePage()
  const known = event.id ? (event as Happening) : undefined
  return (
    <SectionForm
      label={name}
      close={close}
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
          <Field
            name="region"
            most={2000}
            label="Історія краю"
            value={event.region}
            hint="Необов’язково: що цікавого відбувалося тоді в цій місцевості."
            long
          />
        </>
      )}
    </SectionForm>
  )
}
function Region({ own, note }: { own: string | null; note: string | undefined }) {
  if (own)
    return (
      <aside aria-label="Історія краю">
        <h4>Історія краю</h4>
        <p>{own}</p>
      </aside>
    )
  if (!note) return null
  return (
    <aside aria-label="Що відбувалося в регіоні">
      <h4>Тим часом у Галичині</h4>
      <p>{note}</p>
      <a href={source.url} target="_blank" rel="noreferrer">
        {source.name}
      </a>
    </aside>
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
}
function Told({ chapter: { name, date, place, notes, photos }, partner, proofs }: Omit<PassageProps, 'note'>) {
  const { person } = usePage()
  const { proof, text } = standing(notes)
  return (
    <>
      <h3>{name}</h3>
      {partner && <p className="with">{partner}</p>}
      <p>{[date, place].filter(Boolean).join(', ')}</p>
      {proof && <p className="with">{proof}</p>}
      {text && <p>{text}</p>}
      {photos.length > 0 && <Gallery name={person.display_name} photos={photos} />}
      <Proofs rows={proofs} />
    </>
  )
}
type Section = ReturnType<typeof useSection>
/** Two buttons side by side: opening one clears what the other said last. */
const apart = (one: Section, other: Section): Section => ({
  ...one,
  edit: () => {
    other.close()
    one.edit()
  },
})
/** An event with everything that belongs to it, and the buttons to change just this. */
export function Passage({ chapter, partner, proofs, note }: PassageProps) {
  const { record } = usePage()
  const section = useSection()
  const adding = useSection()
  const event = record.events.find(({ id }) => id === chapter.key)
  const { name, year, region } = chapter
  return (
    <section className="passage" data-divide>
      <p className="when">{year ?? <span>Без дати</span>}</p>
      <div>
        {section.open && event ? (
          <>
            <h3>{nameOf(event)}</h3>
            <EventForm event={event} name={name} close={section.close} />
          </>
        ) : (
          <Told {...{ chapter, partner, proofs }} />
        )}
        {event && (
          <Waiting
            of={({ proposal }) => changesEvent(proposal, event.id)}
          />
        )}
        {event && adding.open && <NewPhoto event={event} close={adding.close} />}
        {event && !section.open && !adding.open && (
          <div className="edits">
            <EditButton section={apart(section, adding)} what={name}>
              Редагувати
            </EditButton>
            <EditButton section={apart(adding, section)} what={name} sign="picture">
              Додати фото
            </EditButton>
          </div>
        )}
      </div>
      <Region own={region} note={note} />
    </section>
  )
}
