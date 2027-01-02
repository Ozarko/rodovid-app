import { useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Act } from '../family-ui/Act'
import { Face } from '../family-ui/Face'
import { Finder } from '../family-ui/Finder'
import type { Graph, Node } from '../family-ui/graph'
import { Hem } from '../family-ui/Hem'
import { hasPassed } from '../family-ui/life'
import { useLife } from '../family-ui/lives'
import { useSection } from '../family-ui/page'
import { Failed } from '../outage/Failed'
import { createInvite, type GuestRole } from './admin-api'
import { MailForm } from './mail-form'

interface Props {
  graph: Graph
  /** People who already have an account or an invitation that still works. */
  taken: Set<string>
  onChanged: () => void
  /** Who is being invited. An old invitation may begin anew from the list below. */
  guest: string | undefined
  choose: (person: string | undefined) => void
  say: (what: string) => void
}

/** An invitation is for one person of the tree: first they are found, then the letter is ready to be handed over. */
export function InviteForm({ graph, taken, onChanged, guest, choose, say }: Props) {
  const life = useLife()
  const search = useSection()
  const person = graph.get(guest ?? '')
  const [flown, fly] = useState<Flown>()
  const start = () => {
    say('')
    choose(undefined)
    search.edit()
  }
  if (search.open)
    return (
      <Finder
        graph={graph}
        people={[...graph.values()].filter((one) => !taken.has(one.id) && !hasPassed(one.id, (id) => graph.get(id)?.children ?? [], life))}
        close={search.close}
        pick={(found) => {
          choose(found)
          search.close()
        }}
      />
    )
  if (flown && !person) return <Gone {...flown} again={() => { fly(undefined); start() }} done={() => { fly(undefined) }} />
  if (!person)
    return (
      <Act ref={search.button} sign="add" type="submit" onClick={start}>
        Запросити людину
      </Act>
    )
  return (
    <Invitee
      key={person.id}
      person={person}
      onChanged={onChanged}
      start={start}
      done={() => { choose(undefined) }}
      sent={(email, role) => {
        say('')
        fly({ name: person.display_name, email, role })
        choose(undefined)
        onChanged()
      }}
    />
  )
}
interface InviteeProps {
  person: Node
  onChanged: () => void
  start: () => void
  done: () => void
  sent: (email: string, role: GuestRole) => void
}
/** The role is chosen anew for everybody, and everybody is a reader until said otherwise. */
function Invitee({ person, onChanged, start, done, sent }: InviteeProps) {
  const [role, cast] = useState<GuestRole>('viewer')
  const invite = useMutation({
    mutationFn: async () => (await createInvite(person.id)).action_link,
    onSuccess: onChanged,
  })
  if (invite.data) return <Letter name={person.display_name} link={invite.data} done={done} />
  return (
    <Guest person={person}>
      <MailForm person={person.id} name={person.display_name} {...{ role, cast }} sent={(email) => { sent(email, role) }}>
        <Act sign="edit" disabled={invite.isPending} onClick={start}>Інша людина</Act>
      </MailForm>
      {role === 'admin' ? <p className="fine">Адміністратора можна запросити лише листом: посилання може відкрити будь-хто, хто його отримає.</p> : <p className="fine">
        Не знаєте пошти?{' '}
        <button type="button" className="inline" disabled={invite.isPending} onClick={() => { invite.mutate() }}>
          {invite.isPending ? 'Готую посилання…' : 'Передайте посилання самі'}
        </button>
      </p>}
      {invite.isError && <Failed>Не вдалося створити запрошення. Спробуйте ще раз.</Failed>}
    </Guest>
  )
}
interface Flown {
  name: string
  email: string
  role: GuestRole
}
/** The letter is on its way: what the relative will see, and what to do if it does not come. */
function Gone({ name, email, role, again, done }: Flown & { again: () => void; done: () => void }) {
  return (
    <div className="letter">
      <Hem />
      <h3 tabIndex={-1} ref={(title) => { title?.focus() }}>Запрошення надіслано</h3>
      <p>Лист для людини «{name}» пішов на <strong>{email}</strong>.</p>
      <p>У листі є кнопка «Прийняти запрошення». Після неї людина придумає пароль і відразу потрапить у дерево{role === 'admin' && ' з правами адміністратора'}. Лист діє одну добу.</p>
      <p className="fine">Лист не прийшов? Нехай людина гляне у «Спам». Якщо немає й там, натисніть «Запросити знову» у списку нижче. Помилилися в адресі? Там само відкличте запрошення й надішліть нове.</p>
      <div className="actions">
        <Act sign="save" type="submit" onClick={done}>Готово</Act>
        <Act sign="add" onClick={again}>Запросити ще когось</Act>
      </div>
    </div>
  )
}
/** Whoever is being invited, so that nobody writes to the wrong one. */
function Guest({ person, children }: { person: Node; children: ReactNode }) {
  const life = useLife()
  return (
    <div className="guest">
      <Face id={person.id} photo={life(person.id).photo} />
      <div>
        <strong>{person.display_name}</strong>
        {children}
      </div>
    </div>
  )
}

const letterOf = (name: string, link: string) =>
  `Вітаю! Запрошую тебе до нашого родинного архіву «Родовід». Твоє місце в дереві: ${name}.\n\nВідкрий посилання, вкажи свою пошту й придумай пароль:\n${link}\n\nПосилання лише для тебе й діє одну добу.`

function Letter({ name, link, done }: { name: string; link: string; done: () => void }) {
  const [said, say] = useState('')
  const copy = (text: string, word: string) => () => {
    navigator.clipboard.writeText(text).then(
      () => { say(word) },
      () => { say('Не вдалося скопіювати. Виділіть текст і скопіюйте його самі.') },
    )
  }
  const text = letterOf(name, link)
  return (
    <div className="letter">
      <Hem />
      <p className="fine">Запрошення готове. Передайте його лише цій людині: посилання спрацює один раз.</p>
      <blockquote>{text}</blockquote>
      <div className="actions">
        <Act sign="save" type="submit" onClick={copy(text, 'Запрошення скопійовано.')}>Скопіювати запрошення</Act>
        <Act sign="save" onClick={copy(link, 'Посилання скопійовано.')}>Лише посилання</Act>
        <Act sign="cancel" className="quiet" onClick={done}>Готово</Act>
      </div>
      <p role="status">{said}</p>
    </div>
  )
}
