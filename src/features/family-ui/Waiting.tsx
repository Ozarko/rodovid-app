import { Link } from '@tanstack/react-router'
import type { RefObject } from 'react'
import { Act } from './Act'
import { reason, useDecision } from './Decision'
import { useNames } from './known'
import { Linked } from './Linked'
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
        <strong>Запропонована зміна.</strong> {one.mine ? 'Від вас' : `Від: ${one.author ?? 'хтось із родини'}`}, чекає схвалення
      </p>
      <dl>
        {rowsOf(one.proposal, names).map(({ what, was, to }) => (
          <div key={what}>
            <dt>{what}</dt>
            <dd>
              {was && <del>{was}</del>}
              {was && ' '}
              {to && (
                <ins>
                  <Linked text={to} />
                </ins>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {evidence && <p className="fine">Звідки відомо: <Linked text={evidence} /></p>}
      <div className="actions">
        {own && <Verdict one={one} />}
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
      </div>
      {back.isError && <p role="alert">Не вдалося відкликати. Можливо, зміну вже перевірили.</p>}
    </li>
  )
}
/** An administrator decides on the spot. To refuse someone with an answer there is the page of proposals. */
function Verdict({ one }: { one: Pending }) {
  const decision = useDecision(one, () => undefined)
  return (
    <>
      <Act
        sign="save"
        disabled={decision.isPending}
        onClick={() => {
          decision.mutate({ approve: true, note: '' })
        }}
      >
        Схвалити
      </Act>
      {!one.mine && <Link to="/ui/admin">Відхилити з відповіддю</Link>}
      {decision.isError && <p role="alert">{reason(decision.error, true)}</p>}
    </>
  )
}
interface EditProps {
  section: { open: boolean; sent: Sent | undefined; button: RefObject<HTMLButtonElement | null>; edit: (event: { currentTarget: Element }) => void }
  children: string
  /** Which part of the page the button belongs to, for those who only hear it. */
  what: string
  sign?: 'edit' | 'add' | 'picture' | 'camera'
}
const alone = new Set(['edit', 'camera'])
/** The button of a section, and what became of the last change. A pencil and a camera need no words. */
export function EditButton({ section: { sent, button, edit }, children, what, sign = 'edit' }: EditProps) {
  return (
    <div className="edit">
      <Act
        ref={button}
        sign={sign}
        className={alone.has(sign) ? 'bare' : 'quiet'}
        aria-label={`${children}: ${what}`}
        title={alone.has(sign) ? children : undefined}
        onClick={edit}
      >
        {!alone.has(sign) && children}
      </Act>
      <Outcome section={{ sent }} />
    </div>
  )
}
/** What became of the last change. */
export const Outcome = ({ section: { sent } }: { section: { sent: Sent | undefined } }) =>
  sent && <p role="status">{outcomes[sent]}</p>
