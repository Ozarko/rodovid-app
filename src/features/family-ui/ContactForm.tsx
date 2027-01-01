import { useEffect, useRef, useState } from 'react'
import { Failed, Sending } from '../outage/Failed'
import { Act } from './Act'
import { contactFrom, contactKinds, contactWords, isContactKind, type Contact, type ContactKind } from './contact'
import { Field } from './Field'
import { useReach } from './living'
import { useMember } from './member'
import { usePage } from './page'
import type { Changes } from './proposal'
import { doubt } from './question'
import { Select } from './Select'
import { wordsOf } from './SectionForm'
import type { Sent } from './send'
import { forsake, useEscape, useUnsaved, write } from './unsaved'

const options = contactKinds.map((key) => ({ key, label: contactWords[key] }))
const hints: Record<ContactKind, string> = {
  phone: 'Номер із кодом країни або з нуля.',
  viber: 'Номер телефону у Viber.',
  whatsapp: 'Номер телефону у WhatsApp.',
  email: 'Адреса електронної пошти.',
  telegram: 'Ім’я після @, посилання t.me або номер.',
  facebook: 'Посилання на сторінку.',
  instagram: 'Ім’я після @ або посилання.',
  link: 'Адреса, що починається з https://.',
}
/** What the form says: a new contact, another value of a known one, or nothing that can be read. */
function read(form: HTMLFormElement, contact: Contact | undefined): Changes<'contact'> | 'same' | undefined {
  const words = wordsOf(form)
  const kind = words('kind')
  const value = isContactKind(kind) ? contactFrom(kind, words('value')) : undefined
  if (!value) return undefined
  if (kind === contact?.kind && value === contact.value) return 'same'
  return { ...(contact && known(contact)), to: { kind, value } }
}
const known = ({ id, kind, value }: Contact) => ({ id, was: { kind, value } })

function useKeep(contact: Contact | undefined, close: (sent?: Sent) => void) {
  const { person } = usePage()
  const reach = useReach()
  const [wrong, mark] = useState(false)
  const keep = (changes: Changes<'contact'>) => {
    reach.mutate({ person: person.id, changes }, { onSuccess: close })
  }
  return {
    ...{ wrong, busy: reach.isPending, failed: reach.isError },
    save: (form: HTMLFormElement) => {
      const changes = read(form, contact)
      mark(!changes)
      if (changes === 'same') close()
      else if (changes) keep(changes)
    },
    remove: async () => {
      if (!contact) return
      const yes = await doubt(`Прибрати контакт «${contactWords[contact.kind]}»? Повернути його не можна.`, 'Прибрати')
      if (yes) keep({ ...known(contact), remove: true })
    },
  }
}
export function ContactForm({ contact, close }: { contact: Contact | undefined; close: (sent?: Sent) => void }) {
  const form = useRef<HTMLFormElement>(null)
  const [kind, pick] = useState(contact?.kind)
  const { wrong, busy, failed, save, remove } = useKeep(contact, close)
  const hint = kind && hints[kind]
  useEffect(() => {
    form.current?.querySelector<HTMLElement>(contact ? 'input' : 'select')?.focus({ preventScroll: true })
  }, [contact])
  useUnsaved(form)
  useEscape(form, () => {
    if (!busy)
      void forsake(form.current).then((yes) => {
        if (yes) close()
      })
  })
  return (
    <form
      ref={form}
      className="editor"
      aria-label="Контакт"
      onInput={write}
      onSubmit={(event) => {
        event.preventDefault()
        save(event.currentTarget)
      }}
    >
      <Select
        name="kind"
        label="Що це"
        options={options}
        value={contact?.kind}
        pick={(key) => {
          if (isContactKind(key)) pick(key)
        }}
      />
      <Field
        name="value"
        label={kind ? contactWords[kind] : 'Контакт'}
        value={contact?.value}
        hint={hint}
        wrong={wrong ? `Перевірте, чи все написано правильно. ${hint ?? ''}` : undefined}
        required
      />
      <div className="foot">
        <Buttons known={!!contact} {...{ busy, close, remove }} />
        {busy && <Sending />}
        {failed && <Failed kept>Не вдалося зберегти. Усе лишилося у формі, спробуйте ще раз.</Failed>}
      </div>
      <Afterwards />
    </form>
  )
}
const Afterwards = () => (
  <p className="fine">
    Контакти бачать лише учасники архіву, що ввійшли.
    {useMember().role !== 'admin' && ' Зміна чекатиме, доки її схвалить адміністратор.'}
  </p>
)
interface ButtonsProps {
  known: boolean
  busy: boolean
  close: () => void
  remove: () => Promise<void>
}
function Buttons({ known, busy, close, remove }: ButtonsProps) {
  return (
    <div className="actions">
      <Act sign="save" type="submit" disabled={busy}>
        Зберегти
      </Act>
      <Act
        sign="cancel"
        disabled={busy}
        onClick={() => {
          close()
        }}
      >
        Скасувати
      </Act>
      {known && (
        <Act
          sign="remove"
          className="danger"
          disabled={busy}
          onClick={() => {
            void remove()
          }}
        >
          Прибрати контакт
        </Act>
      )}
    </div>
  )
}
