import { useState } from 'react'
import { inOrder, nameOf, placeInWords, takenOf, type Happening } from './chapters'
import { photoFrom, type Tied } from './draft'
import { seen, type Photo, type Tag } from './extras'
import { Field } from './Field'
import { personal } from './Ground'
import { usePaperOf, usePapers } from './living'
import { unread, usePage } from './page'
import { sorted } from './papers'
import { inWords } from './proposal'
import { partnerIn } from './record'
import { SectionForm } from './SectionForm'
import { Select } from './Select'
import type { Sent } from './send'
import { Tagging } from './Tagging'

export interface Shown {
  kind: Photo['kind']
  people: Tag[]
  events: string[]
}
export const tiedOf = ({ kind, people, events }: Shown): Tied => ({
  kind,
  people,
  events,
})

interface FieldsProps {
  src: string | undefined
  shown: Shown
  set: (shown: Shown) => void
  description?: string | null
  taken: string
  wrong: string[]
  /** Which document of someone alive it is, if somebody has already told. */
  sort?: string | undefined
}
/** Everything told about one picture. */
export function PhotoFields({ src, shown, set, description, taken, wrong, sort }: FieldsProps) {
  const paper = shown.kind === 'document'
  return (
    <div className="picture">
      <Tagging
        src={src}
        paper={shown.kind === 'document'}
        people={shown.people}
        set={(people) => {
          set({ ...shown, people })
        }}
      />
      <div>
        <Field
          name="description"
          most={2000}
          label="Опис"
          value={description}
          hint={paper ? 'Що це за запис і про кого він.' : 'Хто, де й з якої нагоди. Одне речення вже добре.'}
          wrong={wrong.includes('description') ? 'Напишіть хоча б кілька слів.' : undefined}
          long
          required
        />
        <Field
          name="taken"
          label="Рік або дата"
          value={taken}
          hint={paper ? 'Дата запису. Можна лише рік.' : 'Можна лише рік або «близько 1975».'}
          wrong={wrong.includes('taken') ? unread : undefined}
          required
        />
        <Occasions {...{ shown, set }} wrong={wrong.includes('events')} />
        <Sort paper={paper} {...{ set, shown, sort }} />
      </div>
    </div>
  )
}
type SortProps = Pick<FieldsProps, 'shown' | 'set' | 'sort'> & { paper: boolean }
/** Whether it is a document. Of someone alive the archive takes only those from its list. */
function Sort({ paper, shown, set, sort }: SortProps) {
  const alive = !usePage().record.passed
  const kinds = usePapers()
  if (alive && !kinds.length && !paper) return null
  return (
    <>
      <label className="tick">
        <input
          type="checkbox"
          checked={paper}
          onChange={({ target }) => {
            set({ ...shown, kind: target.checked ? 'document' : 'photo' })
          }}
        />
        Це документ, а не світлина
      </label>
      {paper && alive && kinds.length > 0 && (
        <Select key={sort} name="sort" label="Який це документ" options={kinds} value={sort} hint={personal} />
      )}
    </>
  )
}
/** Events of this person. A picture keeps its events of other people, which are not listed here. */
function Occasions({ shown, set, wrong }: Pick<FieldsProps, 'shown' | 'set'> & { wrong: boolean }) {
  const { graph, person, record } = usePage()
  const events = inOrder(record.events)
  const alike = (one: Happening) => events.filter(({ kind, date_text }) => kind === one.kind && date_text === one.date_text).length > 1
  return (
    <fieldset className="occasions">
      <legend>До якої події належить</legend>
      {events.map((event) => {
        const name = [nameOf(event), partnerIn(graph, person, event.family_id)].filter(Boolean).join(': ')
        return (
          <label key={event.id} className="tick">
            <input
              type="checkbox"
              checked={shown.events.includes(event.id)}
              onChange={({ target }) => {
                const others = shown.events.filter((id) => id !== event.id)
                set({
                  ...shown,
                  events: target.checked ? [...others, event.id] : others,
                })
              }}
            />
            {[name, inWords(event.date_text), alike(event) && placeInWords(event.place)].filter(Boolean).join(', ')}
          </label>
        )
      })}
      {wrong && <p role="alert">Виберіть хоча б одну подію.</p>}
    </fieldset>
  )
}
interface PhotoFormProps {
  photo: Photo
  src: string | undefined
  close: (sent?: Sent) => void
}
/** A picture of the archive, open for change. */
export function PhotoForm({ photo, src, close }: PhotoFormProps) {
  const { person, record } = usePage()
  const sort = usePaperOf(photo.kind === 'document' && !record.passed ? photo.id : undefined)
  const [shown, set] = useState<Shown>({
    kind: photo.kind,
    people: photo.people,
    events: photo.events,
  })
  const paper = photo.kind === 'document'
  const was = {
    ...tiedOf(photo),
    description: photo.description,
    date_text: photo.date_text,
    paper: sort,
  }
  return (
    <SectionForm
      label={paper ? 'Документ' : 'Світлина'}
      proven={false}
      paperless
      close={close}
      read={(read) => {
        const { wrong, changes: told } = photoFrom(read, tiedOf(shown), photo.date_text)
        const to = sorted(told, read('sort'))
        const touched = Object.entries(to ?? {}).some(
          ([key, value]) => JSON.stringify(value) !== JSON.stringify(was[key as keyof typeof was]),
        )
        const changes = { id: photo.id, was: seen(photo), ...(to && { to }) }
        const parcel = () => ({
          letter: () => ({
            kind: 'photo' as const,
            person: person.id,
            changes,
          }),
        })
        return { wrong, ...(touched && { changes: parcel }) }
      }}
      removal={{
        word: paper ? 'Видалити документ' : 'Видалити світлину',
        ask: `${paper ? 'Видалити цей документ? Він' : 'Видалити цю світлину? Вона'} зникне в усіх, але адміністратор зможе повернути.`,
        parcel: (evidence) => ({
          letter: () => ({
            kind: 'photo',
            person: person.id,
            changes: { evidence, id: photo.id, remove: true },
          }),
        }),
      }}
    >
      {(wrong) => (
        <PhotoFields
          {...{ src, shown, set, wrong, sort }}
          description={photo.description}
          taken={photo.date_text ? inWords(photo.date_text) : takenOf(photo)}
        />
      )}
    </SectionForm>
  )
}
