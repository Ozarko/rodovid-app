import { useState } from 'react'
import { useMutation, type UseMutationResult } from '@tanstack/react-query'
import { Act } from '../family-ui/Act'
import { count } from '../family-ui/books'
import type { Graph } from '../family-ui/graph'
import { Failed } from '../outage/Failed'
import { revokeInvite, sendInvite } from './admin-api'
import type { FamilyInvite } from './admin-api'
import { AskAdmin } from './AskAdmin'
import { Row } from './Row'
import { isOpen } from './waiting'

const moment = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

function statusOf(invitation: FamilyInvite) {
  const { claimed_at, revoked_at, failed_at, finalized_at, expires_at } = invitation
  if (claimed_at) return `Прийнято ${moment.format(new Date(claimed_at))}`
  if (revoked_at) return `Відкликано ${moment.format(new Date(revoked_at))}`
  if (!isOpen(invitation)) return `Не використано, строк минув ${moment.format(new Date(expires_at))}`
  const till = `Діє до ${moment.format(new Date(expires_at))}`
  if (failed_at) return `Лист не надіслався. ${till}`
  return `${finalized_at ? 'Лист надіслано, чекаємо підтвердження пошти' : 'Ще не відкрито'}. ${till}`
}

interface ListProps {
  graph: Graph
  invitations: FamilyInvite[]
  /** People who read the archive already. */
  inside: Set<string>
  onChanged: () => void
  say: (what: string) => void
  /** Nobody knows the address, so the invitation begins anew. */
  choose: (person: string) => void
}
export function InviteList({ invitations, inside, ...told }: ListProps) {
  const open = invitations.filter((one) => isOpen(one))
  const past = invitations.filter((one) => !isOpen(one))
  const busy = new Set([...inside, ...open.map(({ person_id }) => person_id)])
  // One person may have several old invitations, and only the latest of them leads to a new one.
  const latest = past.filter((one, i) => !busy.has(one.person_id) && past.findIndex((other) => other.person_id === one.person_id) === i)
  const row = (again: boolean) => (one: FamilyInvite) => <Invite key={one.id} invitation={one} again={again} {...told} />
  return (
    <>
      {open.length > 0 && <ul className="folk">{open.map(row(true))}</ul>}
      {past.length > 0 && <details className="decided">
        <summary>{count(past.length, ['минуле запрошення', 'минулі запрошення', 'минулих запрошень'])}</summary>
        <ul className="folk">{past.map((one) => row(latest.includes(one))(one))}</ul>
      </details>}
    </>
  )
}

interface InviteProps extends Omit<ListProps, 'invitations' | 'inside'> {
  invitation: FamilyInvite
  again: boolean
}
const isAdmin = ({ role }: FamilyInvite) => role === 'admin'
/** A new letter to the same address, with the same rights. One that still works is taken back first. */
function useAgain({ invitation, onChanged, say, choose }: InviteProps) {
  const { id, person_id, reserved_email: email } = invitation
  return useMutation({
    mutationFn: async () => {
      if (isOpen(invitation)) await revokeInvite(id)
      return email ? sendInvite(person_id, email, isAdmin(invitation) ? 'admin' : 'viewer') : undefined
    },
    onSuccess: (remark) => {
      if (!email) choose(person_id)
      say(remark ?? (email ? `Запрошення надіслано на ${email} ще раз. Діє лише посилання з нового листа, одну добу.` : ''))
    },
    // The old one may be gone even when the new one did not go.
    onSettled: onChanged,
  })
}
function Invite(props: InviteProps) {
  const { graph, invitation, onChanged } = props
  const revoke = useMutation({ mutationFn: () => revokeInvite(invitation.id), onSuccess: onChanged })
  const anew = useAgain(props)
  return (
    <Row graph={graph} id={invitation.person_id} name={stranger}>
      <p className="fine">{[invitation.reserved_email, isAdmin(invitation) && 'Адміністратором', statusOf(invitation)].filter(Boolean).join('. ')}</p>
      <Ways {...props} {...{ revoke, anew }} />
      {revoke.isError && <Failed>Не вдалося відкликати запрошення. Спробуйте ще раз.</Failed>}
      {anew.isError && <Failed>Не вдалося запросити знову. Спробуйте ще раз.</Failed>}
    </Row>
  )
}
const stranger = 'Людина не в дереві'
type Call = Pick<UseMutationResult<unknown, Error, void>, 'isPending' | 'mutate'>
/** What can be done with an invitation. The rights of an administrator are asked about again each time. */
function Ways({ graph, invitation, again, revoke, anew }: InviteProps & { revoke: Call; anew: Call }) {
  const { reserved_email: email, person_id: person } = invitation
  const [asked, ask] = useState(false)
  const busy = revoke.isPending || anew.isPending
  const back = () => { ask(false) }
  if (asked && email) return <AskAdmin name={graph.get(person)?.display_name ?? stranger} {...{ email, busy, back }} yes={() => { anew.mutate(undefined, { onSettled: back }) }} />
  return (
    <div className="words">
      {again && <Act sign="add" className="quiet" disabled={busy} onClick={() => { if (email && isAdmin(invitation)) ask(true); else anew.mutate() }}>
        {anew.isPending ? 'Надсилаю…' : 'Запросити знову'}
      </Act>}
      {isOpen(invitation) && <Act sign="cancel" className="quiet" disabled={busy} onClick={() => { revoke.mutate() }}>Відкликати</Act>}
    </div>
  )
}
