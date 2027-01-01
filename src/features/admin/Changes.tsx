import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Act } from '../family-ui/Act'
import { Finder } from '../family-ui/Finder'
import type { Graph } from '../family-ui/graph'
import { Failed } from '../outage/Failed'
import { bindPerson } from './admin-api'
import { revokeMember, setRole, type Reader } from './members'

/** What to say about a change, and whether its row leaves the list. */
export type Done = (what: string, gone?: boolean) => void
interface ChangesProps {
  reader: Reader
  name: string
  graph: Graph
  me: string
  /** The database knows how to change members. */
  able: boolean
  close: () => void
  done: Done
}
type Step = 'find' | 'role' | 'leave'
/** Everything that can be changed about one reader, one thing at a time. */
export function Changes({ reader, name, graph, me, able, close, done }: ChangesProps) {
  const [step, go] = useState<Step>()
  const { user_id: user, person_id: person, role, email } = reader
  const bind = useMutation({
    mutationFn: (to: string | null) => bindPerson(user, to),
    onSuccess: (_, to) => {
      close()
      done(to ? 'Місце в дереві змінено.' : 'Акаунт від’єднано від дерева.')
    },
  })
  const back = () => { go(undefined) }
  if (step === 'find') return <>
    <Finder graph={graph} people={[...graph.values()]} close={back} pick={(id) => { bind.mutate(id) }} />
    {bind.isError && <Failed>Не вдалося зберегти. Можливо, це місце вже має інший акаунт.</Failed>}
  </>
  if (step) return <Sure {...{ step, reader, name, back }} done={(what, gone) => { if (!gone) close(); done(what, gone) }} />
  return (
    <div className="changes">
      <p>{email === undefined ? 'Пошту стане видно після оновлення бази.' : email}</p>
      <div className="words">
        <Act sign="edit" className="quiet" disabled={bind.isPending} onClick={() => { go('find') }}>{person ? 'Це інша людина' : 'Знайти в дереві'}</Act>
        {person && <Act sign="cancel" className="quiet" disabled={bind.isPending} onClick={() => { bind.mutate(null) }}>Від’єднати від дерева</Act>}
        {user !== me && able && <Rights admin={role === 'admin'} go={go} />}
        <Act sign="back" className="quiet" onClick={close}>Закрити</Act>
      </div>
      <Limits mine={user === me} able={able} />
      {bind.isError && <Failed>Не вдалося зберегти. Спробуйте ще раз.</Failed>}
    </div>
  )
}
const Rights = ({ admin, go }: { admin: boolean; go: (step: Step) => void }) => (
  <>
    <Act sign="save" className="quiet" onClick={() => { go('role') }}>{admin ? 'Зняти права адміністратора' : 'Зробити адміністратором'}</Act>
    <Act sign="remove" className="quiet" onClick={() => { go('leave') }}>Забрати доступ</Act>
  </>
)
/** Why something cannot be changed here. */
function Limits({ mine, able }: { mine: boolean; able: boolean }) {
  if (mine) return <p className="fine">Свій доступ змінити не можна, це робить інший адміністратор.</p>
  return able ? null : <p className="fine">Змінити роль або забрати доступ можна буде після оновлення бази.</p>
}

const toFocus = (button: HTMLButtonElement | null) => { button?.focus({ preventScroll: true }) }
interface SureProps {
  step: 'role' | 'leave'
  reader: Reader
  name: string
  back: () => void
  done: Done
}
/** What will happen is said before it happens. */
function wordsFor(step: SureProps['step'], admin: boolean) {
  if (step === 'leave') return {
    told: 'Архів для цієї людини закриється одразу. Посилання на файли, які вона вже відкрила, діятимуть ще до години. Акаунт і пропозиції лишаться, доступ можна повернути.',
    yes: 'Забрати доступ',
    after: 'Доступ забрано.',
  }
  return admin
    ? { told: 'Людина й далі читатиме архів і пропонуватиме зміни, але не схвалюватиме їх і не запрошуватиме.', yes: 'Зняти права', after: 'Права адміністратора знято.' }
    : { told: 'Людина зможе схвалювати зміни, запрошувати, змінювати ролі й забирати доступ.', yes: 'Зробити адміністратором', after: 'Тепер це адміністратор.' }
}
function Sure({ step, reader, name, back, done }: SureProps) {
  const admin = reader.role === 'admin'
  const { told, yes, after } = wordsFor(step, admin)
  const act = useMutation({
    mutationFn: () => (step === 'leave' ? revokeMember(reader.user_id) : setRole(reader.user_id, admin ? 'viewer' : 'admin')),
    onSuccess: () => { done(`${name}. ${after}`, step === 'leave') },
  })
  return (
    <div className="changes" role="group" aria-label={`${yes}: ${name}`}>
      <p>{told}</p>
      <div className="actions">
        <Act sign={step === 'leave' ? 'remove' : 'save'} disabled={act.isPending || act.isSuccess} onClick={() => { act.mutate() }}>{yes}</Act>
        <Act ref={toFocus} sign="cancel" className="quiet" disabled={act.isPending} onClick={back}>Скасувати</Act>
      </div>
      {act.isError && <Failed>Не вдалося зберегти. Оновіть сторінку й спробуйте ще раз.</Failed>}
    </div>
  )
}
