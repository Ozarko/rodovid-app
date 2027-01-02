import { yearsAt, type Address } from './homes'
import { nameOf, placesOf } from './chapters'
import { addressFrom, movedOut } from './draft'
import { Field } from './Field'
import { Lands } from './Lands'
import { yearOf } from './life'
import { unread, usePage, useSection } from './page'
import { inWords } from './proposal'
import { Reason } from './Reason'
import { partnerIn } from './record'
import { SectionForm } from './SectionForm'
import type { Pending, Sent } from './send'
import { EditButton, Waiting } from './Waiting'

function AddressForm({ home, close }: { home?: Address; close: (sent?: Sent) => void }) {
  const { person, record } = usePage()
  const send = (changes: ReturnType<typeof movedOut>) => (evidence: string) => ({
    letter: () => ({ kind: 'edit' as const, person: person.id, changes: { evidence, ...changes } }),
  })
  return (
    <SectionForm
      label="Адреса"
      close={close}
      proven={record.passed}
      read={(read) => {
        const { changes, ...rest } = addressFrom(home, read)
        return { ...rest, ...(changes && { changes: send(changes) }) }
      }}
      removal={
        home && {
          word: 'Видалити адресу',
          ask: `Видалити адресу «${home.address}»? Адміністратор зможе її повернути.`,
          parcel: send(movedOut(home)),
        }
      }
    >
      {(wrong) => {
        const help = (key: string) => (wrong.includes(key) ? unread : undefined)
        return (
          <>
            <Field
              name="address"
              label="Де саме"
              value={home?.address}
              hint="Село чи місто, а якщо відомо, то й вулиця з будинком."
              required
            />
            <div className="pair">
              <Field name="from_date" label="Від" value={inWords(home?.from_date)} hint="Рік" wrong={help('from_date')} />
              <Field name="to_date" label="До" value={inWords(home?.to_date)} hint="Рік" wrong={help('to_date')} />
            </div>
          </>
        )
      }}
    </SectionForm>
  )
}
const about = (match: (id: string | null | undefined) => boolean, person: string) => (one: Pending) =>
  one.person_id === person && one.proposal.kind === 'edit' && one.proposal.changes.addresses.some(({ id }) => match(id))

function Home({ home }: { home: Address }) {
  const { person } = usePage()
  const section = useSection()
  return (
    <li>
      {section.open ? (
        <AddressForm home={home} close={section.close} />
      ) : (
        <>
          <div className="headline">
            <strong>{home.address}</strong>
            {home.short ? (
              <Reason ask="Чому адресу показано не повністю">
                Повну адресу живих людей ми не показуємо, щоб її випадково не переслали далі. Якщо вона потрібна, краще
                напишіть чи зателефонуйте людині напряму.
              </Reason>
            ) : (
              <EditButton section={section} what={home.address}>
                Редагувати
              </EditButton>
            )}
          </div>
          {yearsAt(home.from_date, home.to_date) && <p className="with">{yearsAt(home.from_date, home.to_date)}</p>}
        </>
      )}
      <Waiting of={about((id) => id === home.id, person.id)} />
    </li>
  )
}
/** While no address is known, the places of this life are told, each with what happened there. */
function Places() {
  const { graph, person, record } = usePage()
  const places = placesOf(record.events)
  if (!places.length) return <p className="with">Адрес ще ніхто не записав.</p>
  return (
    <>
      <p className="with">Адрес ще ніхто не записав. Ось місця, відомі з подій:</p>
      <ul>
        {places.map(({ place, events }) => (
          <li key={place}>
            <strong>{place}</strong>
            <p className="with">
              {/* One birth may have several records, and they say the same. */}
              {[
                ...new Set(
                  events.map((event) =>
                    [nameOf(event).toLowerCase(), partnerIn(graph, person, event.family_id), yearOf(event.date_text)]
                      .filter(Boolean)
                      .join(', '),
                  ),
                ),
              ].join('; ')}
            </p>
          </li>
        ))}
      </ul>
    </>
  )
}
/** Every home of a life, one after another. */
export function Addresses() {
  const { person, record } = usePage()
  const adding = useSection()
  return (
    <section className="wide homes" data-divide>
      <h2>Де мешкали</h2>
      {!record.addresses.length && <Places />}
      {record.addresses.length > 0 && (
        <ul>
          {record.addresses.map((home) => (
            <Home key={home.id} home={home} />
          ))}
        </ul>
      )}
      <Lands events={record.events} person={person.id} />
      <Waiting of={about((id) => !id, person.id)} />
      {adding.open ? (
        <AddressForm close={adding.close} />
      ) : (
        <EditButton section={adding} what={person.display_name} sign="add">
          Додати адресу
        </EditButton>
      )}
    </section>
  )
}
