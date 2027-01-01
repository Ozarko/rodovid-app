import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Act } from '../family-ui/Act'
import { count } from '../family-ui/books'
import type { Graph } from '../family-ui/graph'
import { useSection } from '../family-ui/page'
import { Failed } from '../outage/Failed'
import { Changes, type Done } from './Changes'
import { restoreMember, type Former, type Reader } from './members'
import { Row } from './Row'
import { onDate } from './waiting'

const roles = {
  admin: 'Адміністратор, схвалює зміни й запрошує',
  editor: 'Редактор, пропонує зміни',
  viewer: 'Переглядає й пропонує зміни',
}
const nobody = 'Акаунт без людини в дереві'
const entered: Record<string, string> = { M: 'Востаннє входив', F: 'Востаннє входила' }
/** Their kin is said only when the tree knows it. */
function seen({ joined_at, last_sign_in_at }: Reader, sex: string | null | undefined) {
  const now = new Date()
  const last = last_sign_in_at && `${entered[sex ?? ''] ?? 'Останній вхід:'} ${onDate(last_sign_in_at, now)}`
  return [joined_at && `З нами з ${onDate(joined_at, now)}`, last].filter(Boolean).join('. ')
}

interface ReadersProps {
  graph: Graph
  readers: Reader[]
  /** Undefined while the database cannot change members yet. */
  formers: Former[] | undefined
  /** Who is looking. */
  me: string
  onChanged: () => void
}
/** Who reads the archive, and who used to. */
export function Readers({ readers, formers, ...told }: ReadersProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [said, say] = useState('')
  // The one who looks comes first, and accounts nobody has tied to the tree come last.
  const order = ({ user_id, person_id }: Reader) => (user_id === told.me ? 0 : person_id ? 1 : 2)
  const done: Done = (what, gone) => {
    say(what)
    told.onChanged()
    // The row goes away together with the button that was in focus.
    if (gone) heading.current?.focus({ preventScroll: true })
  }
  return (
    <section className="readers" data-divide>
      <h2 ref={heading} tabIndex={-1}>Хто читає архів</h2>
      <p role="status">{said}</p>
      <ul className="folk">
        {[...readers].sort((a, b) => order(a) - order(b)).map((reader) => (
          <Member key={reader.user_id} {...told} reader={reader} able={!!formers} done={done} />
        ))}
      </ul>
      {!!formers?.length && <details className="decided">
        <summary>{count(formers.length, ['колишній читач', 'колишні читачі', 'колишніх читачів'])}</summary>
        <ul className="folk">
          {formers.map((former) => <Gone key={former.user_id} graph={told.graph} former={former} done={done} />)}
        </ul>
      </details>}
    </section>
  )
}

interface MemberProps extends Omit<ReadersProps, 'readers' | 'formers'> {
  reader: Reader
  able: boolean
  done: Done
}
function Member({ reader, ...told }: MemberProps) {
  const section = useSection()
  const person = told.graph.get(reader.person_id ?? '')
  const mine = reader.user_id === told.me
  return (
    <Row graph={told.graph} id={reader.person_id} name={nobody}>
      <p className="fine">{[mine && 'Це ви', roles[reader.role]].filter(Boolean).join('. ')}</p>
      <p className="fine">{seen(reader, person?.sex)}</p>
      {section.open
        ? <Changes {...told} reader={reader} name={person?.display_name ?? reader.email ?? nobody} close={section.close} />
        : <Act ref={section.button} sign="edit" className="quiet" aria-label={`Змінити: ${person?.display_name ?? nobody}`} onClick={section.edit}>
          Змінити
        </Act>}
    </Row>
  )
}

function Gone({ graph, former, done }: { graph: Graph; former: Former; done: Done }) {
  const restore = useMutation({
    mutationFn: () => restoreMember(former.user_id),
    onSuccess: (person) => {
      done(person || !former.person_id ? 'Доступ повернуто.' : 'Доступ повернуто, але місце в дереві вже зайняте. Знайдіть людину в дереві ще раз.', true)
    },
  })
  return (
    <Row graph={graph} id={former.person_id} name={former.email ?? nobody}>
      <p className="fine">{`Доступ забрано ${onDate(former.left_at, new Date())}`}</p>
      <Act sign="add" className="quiet" disabled={restore.isPending} onClick={() => { restore.mutate() }}>Повернути доступ</Act>
      {restore.isError && <Failed>Не вдалося повернути доступ. Спробуйте ще раз.</Failed>}
    </Row>
  )
}
