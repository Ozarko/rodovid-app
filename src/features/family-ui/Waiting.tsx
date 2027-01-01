import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Failed } from '../outage/Failed'
import { Act } from './Act'
import { reason, useDecision } from './Decision'
import { useNames } from './known'
import { smallCopy } from './life'
import { Linked } from './Linked'
import { useLinks } from './links'
import { useMember } from './member'
import { outcomes } from './page'
import { evidenceOf, rowsOf, uploadsOf } from './proposal'
import { justSent, usePending, useTakeBack, type Pending, type Sent } from './send'

/** Changes that wait for a decision, right where they will appear. */
export function Waiting({ of }: { of: (one: Pending) => boolean }) {
  const waiting = usePending().data?.filter(of) ?? []
  const [said, say] = useState('')
  // The word about a decision is read once, and then the page is only the record again.
  useEffect(() => {
    if (!said) return
    const over = setTimeout(say, 7000, '')
    return () => {
      clearTimeout(over)
    }
  }, [said])
  return (
    <>
      {waiting.length > 0 && (
        <ul className="waiting">
          {waiting.map((one) => (
            <Item key={one.id} one={one} say={say} />
          ))}
        </ul>
      )}
      {said && (
        <p role="status" className="settled">
          {said}
        </p>
      )}
    </>
  )
}
/** New pictures of a proposal. They are seen before they join the archive. */
function Brought({ paths }: { paths: string[] }) {
  const links = useLinks(paths.map(smallCopy))
  return paths.map((path) => {
    const src = links?.get(smallCopy(path))
    return src && <img key={path} src={src} alt="Запропоноване зображення" />
  })
}
/** A proposal that has just been sent is brought into sight, and says so itself. */
function useArrival(id: string) {
  const place = useRef<HTMLLIElement>(null)
  const [fresh] = useState(() => justSent.has(id))
  useEffect(() => {
    if (!justSent.delete(id)) return
    const { top, bottom } = place.current?.getBoundingClientRect() ?? { top: 0, bottom: 0 }
    if (top < 90 || bottom > innerHeight) place.current?.scrollIntoView({ block: 'center' })
  }, [id])
  return { place, fresh }
}
/** What happens to a proposal from here on, for whoever made it. */
const Afterwards = () => (
  <p className="fine">
    {useMember().role === 'admin'
      ? 'Поки ви її не схвалите, у записі все лишається як було.'
      : 'Адміністратор її перегляне. Якщо схвалить, запис оновиться; якщо відхилить, його відповідь буде на цій сторінці. Доти в записі все лишається як було.'}
  </p>
)
function Item({ one, say }: { one: Pending; say: (what: string) => void }) {
  const own = useMember().role === 'admin'
  const back = useTakeBack()
  const names = useNames([one.proposal])
  const evidence = evidenceOf(one.proposal)
  const { place, fresh } = useArrival(one.id)
  return (
    <li ref={place}>
      <p>
        <strong>{fresh ? 'Зміну надіслано.' : 'Запропонована зміна.'}</strong> {one.mine ? 'Від вас' : `Від: ${one.author ?? 'хтось із родини'}`}, чекає схвалення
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
      <Brought paths={uploadsOf(one.proposal)} />
      {evidence && <p className="fine">Звідки відомо: <Linked text={evidence} /></p>}
      {one.mine && <Afterwards />}
      <div className="actions">
        {own && <Verdict one={one} say={say} />}
        {one.mine && (
          <Act
            sign="cancel"
            className="quiet"
            disabled={back.isPending}
            onClick={() => {
              back.mutate(one, {
                onSuccess: () => {
                  say('Пропозицію відкликано.')
                },
              })
            }}
          >
            Відкликати
          </Act>
        )}
      </div>
      {back.isError && <Failed>Не вдалося відкликати. Можливо, зміну вже перевірили.</Failed>}
    </li>
  )
}
/** An administrator decides on the spot. To refuse someone with an answer there is the page of proposals. */
function Verdict({ one, say }: { one: Pending; say: (what: string) => void }) {
  const decision = useDecision(one, () => {
    say('Схвалено, запис оновлено.')
  })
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
      {!one.mine && <Link to="/ui/admin/proposals">Відхилити з відповіддю</Link>}
      {decision.isError && <Failed>{reason(decision.error, true)}</Failed>}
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
/** What became of the last change, for those who listen. Everyone else is led to the proposal itself. */
export const Outcome = ({ section: { sent } }: { section: { sent: Sent | undefined } }) =>
  sent && (
    <p role="status" className="heard">
      {outcomes[sent]}
    </p>
  )
