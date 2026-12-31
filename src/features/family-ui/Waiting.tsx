import { Link } from '@tanstack/react-router'
import type { RefObject } from 'react'
import { Act } from './Act'
import { useNames } from './known'
import { useMember } from './member'
import { outcomes } from './page'
import { evidenceOf, rowsOf } from './proposal'
import { usePending, useTakeBack, type Pending, type Sent } from './send'

/** Changes that wait for a decision, right where they will appear. */
export function Waiting({ of }: { of: (one: Pending) => boolean }) {
  const waiting = usePending().data?.filter(of) ?? []
  if (!waiting.length) return null
  return (
    <ul className="waiting">
      {waiting.map((one) => (
        <Item key={one.id} one={one} />
      ))}
    </ul>
  )
}
function Item({ one }: { one: Pending }) {
  const own = useMember().role === 'admin'
  const back = useTakeBack()
  const names = useNames([one.proposal])
  const evidence = evidenceOf(one.proposal)
  return (
    <li>
      <p>
        <strong>Очікує перевірки.</strong> Запропоновано: {one.mine ? 'вами' : (one.author ?? 'хтось із родини')}
      </p>
      <dl>
        {rowsOf(one.proposal, names).map(({ what, was, to }) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>
              {was && <del>{was}</del>}
              {was && ' '}
              {to && <ins>{to}</ins>}
            </dd>
          </div>
        ))}
      </dl>
      {evidence && <p className="fine">Звідки відомо: {evidence}</p>}
      <div className="actions">
        {one.mine && (
          <Act
            sign="cancel"
            className="quiet"
            disabled={back.isPending}
            onClick={() => {
              back.mutate(one)
            }}
          >
            Відкликати
          </Act>
        )}
        {own && <Link to="/ui/admin">Перевірити</Link>}
      </div>
      {back.isError && <p role="alert">Не вдалося відкликати. Можливо, зміну вже перевірили.</p>}
    </li>
  )
}
interface EditProps {
  section: { open: boolean; sent: Sent | undefined; button: RefObject<HTMLButtonElement | null>; edit: () => void }
  children: string
  /** Which part of the page the button belongs to, for those who only hear it. */
  what: string
  sign?: 'edit' | 'add' | 'picture'
}
/** The quiet button of a section, and what became of the last change. */
export function EditButton({ section: { sent, button, edit }, children, what, sign = 'edit' }: EditProps) {
  return (
    <div className="edit">
      <Act ref={button} sign={sign} className="quiet" aria-label={`${children}: ${what}`} onClick={edit}>
        {children}
      </Act>
      <Outcome section={{ sent }} />
    </div>
  )
}
/** What became of the last change. */
export const Outcome = ({ section: { sent } }: { section: { sent: Sent | undefined } }) =>
  sent && <p role="status">{outcomes[sent]}</p>
