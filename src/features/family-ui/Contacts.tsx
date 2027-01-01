import { useId, useState } from 'react'
import { Act } from './Act'
import { ContactForm } from './ContactForm'
import { contactWords, hrefOf, isRead, wordOf, type Contact } from './contact'
import './contacts.css'
import { useContacts } from './living'
import { useMember } from './member'
import { usePage, useSection } from './page'
import type { Sent } from './send'
import { EditButton, Waiting } from './Waiting'

/** A number and an address of mail open in place, for not every device can call or write by itself. */
function Told({ contact }: { contact: Contact }) {
  const [open, show] = useState(false)
  const id = useId()
  return (
    <>
      <button
        type="button"
        className="quiet"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          show(!open)
        }}
      >
        {wordOf(contact)}
      </button>
      <span id={id}>{open && <a href={hrefOf(contact)}>{contact.value}</a>}</span>
    </>
  )
}
function Line({ contacts }: { contacts: Contact[] }) {
  return contacts.map((contact) => (
    <li key={contact.id}>
      {isRead(contact) ? (
        <Told contact={contact} />
      ) : (
        <a href={hrefOf(contact)} target="_blank" rel="noreferrer">
          {wordOf(contact)}
        </a>
      )}
    </li>
  ))
}
/** Every contact with its pencil, and a place for a new one. */
function Panel({ contacts, close }: { contacts: Contact[]; close: (sent?: Sent) => void }) {
  const [chosen, choose] = useState<Contact | 'new' | undefined>(contacts.length ? undefined : 'new')
  if (chosen) return <ContactForm contact={chosen === 'new' ? undefined : chosen} close={close} />
  return (
    <div className="editor">
      <ul className="contacts">
        {contacts.map((contact) => (
          <li key={contact.id}>
            <span>{contactWords[contact.kind]}</span> {contact.value}
            <Act
              sign="edit"
              className="bare"
              aria-label={`Змінити: ${contactWords[contact.kind]}, ${contact.value}`}
              title="Змінити"
              onClick={() => {
                choose(contact)
              }}
            />
          </li>
        ))}
      </ul>
      <div className="actions">
        <Act
          sign="add"
          onClick={() => {
            choose('new')
          }}
        >
          Додати контакт
        </Act>
        <Act
          sign="cancel"
          onClick={() => {
            close()
          }}
        >
          Закрити
        </Act>
      </div>
    </div>
  )
}
/** How to reach someone alive, in a quiet line under the name. An empty one is seen only by those who keep the archive. */
export function Contacts() {
  const { person, record } = usePage()
  const { role, person_id } = useMember()
  const contacts = useContacts(person.id, !record.passed)
  const section = useSection()
  if (!contacts) return null
  const keeps = contacts.length > 0 || role !== 'viewer' || person_id === person.id
  return (
    <div className="reach">
      {section.open ? (
        <Panel contacts={contacts} close={section.close} />
      ) : (
        <>
          {contacts.length > 0 && (
            <ul aria-label="Контакти">
              <Line contacts={contacts} />
            </ul>
          )}
          {keeps && (
            <EditButton section={section} what={person.display_name} sign={contacts.length ? 'edit' : 'add'}>
              {contacts.length ? 'Змінити контакти' : 'Додати контакт'}
            </EditButton>
          )}
        </>
      )}
      <Waiting of={({ proposal, person_id }) => proposal.kind === 'contact' && person_id === person.id} />
    </div>
  )
}
