import type { ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Act } from '../family-ui/Act'
import { count } from '../family-ui/books'
import { Face } from '../family-ui/Face'
import { Finder } from '../family-ui/Finder'
import type { Graph } from '../family-ui/graph'
import { useLife } from '../family-ui/lives'
import { useSection } from '../family-ui/page'
import { bindPerson, revokeInvite } from './admin-api'
import type { FamilyInvite, FamilyMember } from './admin-api'

const moment = new Intl.DateTimeFormat('uk', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const roles = {
  admin: 'Адміністратор, схвалює зміни й запрошує',
  editor: 'Редактор, пропонує зміни',
  viewer: 'Переглядає й пропонує зміни',
}
/** The sign stands for somebody only when it is known who they are. */
function Row({ graph, id, name, children }: { graph: Graph; id: string | null; name: string; children: ReactNode }) {
  const life = useLife()
  const person = graph.get(id ?? '')
  return (
    <li>
      <Face id={id ?? 'nobody'} photo={id ? life(id).photo : undefined} />
      <div>
        {person ? <Link to="/ui/person/$id" params={{ id: person.id }}>{person.display_name}</Link> : <strong>{name}</strong>}
        {children}
      </div>
    </li>
  )
}

/** An invitation still works while nobody has used it, taken it back or let it run out. */
export const isOpen = ({ claimed_at, revoked_at, expires_at }: FamilyInvite) =>
  !claimed_at && !revoked_at && Date.parse(expires_at) > Date.now()

function statusOf(invitation: FamilyInvite) {
  const { claimed_at, revoked_at, failed_at, finalized_at, expires_at } = invitation
  if (claimed_at) return `Прийнято ${moment.format(new Date(claimed_at))}`
  if (revoked_at) return `Відкликано ${moment.format(new Date(revoked_at))}`
  if (!isOpen(invitation)) return `Не використано, строк минув ${moment.format(new Date(expires_at))}`
  const till = `Діє до ${moment.format(new Date(expires_at))}`
  if (failed_at) return `Лист не надіслався. ${till}`
  return `${finalized_at ? 'Лист надіслано, чекаємо підтвердження пошти' : 'Ще не відкрито'}. ${till}`
}

interface InviteProps {
  graph: Graph
  invitations: FamilyInvite[]
  onChanged: () => void
}
export function InviteList({ graph, invitations, onChanged }: InviteProps) {
  const open = invitations.filter(isOpen)
  const past = invitations.filter((one) => !isOpen(one))
  return (
    <>
      {open.length > 0 && <ul className="folk">
        {open.map((one) => <Invite key={one.id} graph={graph} invitation={one} onChanged={onChanged} />)}
      </ul>}
      {past.length > 0 && <details className="decided">
        <summary>{count(past.length, ['минуле запрошення', 'минулі запрошення', 'минулих запрошень'])}</summary>
        <ul className="folk">
          {past.map((one) => <Invite key={one.id} graph={graph} invitation={one} onChanged={onChanged} />)}
        </ul>
      </details>}
    </>
  )
}

function Invite({ graph, invitation, onChanged }: { graph: Graph; invitation: FamilyInvite; onChanged: () => void }) {
  const revoke = useMutation({ mutationFn: () => revokeInvite(invitation.id), onSuccess: onChanged })
  return (
    <Row graph={graph} id={invitation.person_id} name="Людина не в дереві">
      <p className="fine">{[invitation.reserved_email, statusOf(invitation)].filter(Boolean).join('. ')}</p>
      {isOpen(invitation) && <Act sign="cancel" className="quiet" disabled={revoke.isPending} onClick={() => { revoke.mutate() }}>Відкликати</Act>}
      {revoke.isError && <p role="alert">Не вдалося відкликати запрошення. Спробуйте ще раз.</p>}
    </Row>
  )
}

interface MemberProps {
  graph: Graph
  members: FamilyMember[]
  invitations: FamilyInvite[]
  /** Who is looking. */
  me: string
  onChanged: () => void
}
export function MemberList({ members, invitations, ...told }: MemberProps) {
  // The one who looks comes first, and accounts nobody has tied to the tree come last.
  const order = ({ user_id, person_id }: FamilyMember) => (user_id === told.me ? 0 : person_id ? 1 : 2)
  return (
    <ul className="folk">
      {[...members].sort((a, b) => order(a) - order(b)).map((member) => (
        <Member
          key={member.user_id}
          member={member}
          email={invitations.find((one) => one.claimed_at && one.person_id === member.person_id)?.reserved_email}
          {...told}
        />
      ))}
    </ul>
  )
}

function Member({ member, email, graph, me, onChanged }: Omit<MemberProps, 'members' | 'invitations'> & { member: FamilyMember; email: string | null | undefined }) {
  const search = useSection()
  const bind = useMutation({
    mutationFn: (person: string | null) => bindPerson(member.user_id, person),
    onSuccess: () => { search.close(); onChanged() },
  })
  return (
    <Row graph={graph} id={member.person_id} name="Акаунт без людини в дереві">
      <p className="fine">{[member.user_id === me && 'Це ви', email, roles[member.role]].filter(Boolean).join('. ')}</p>
      {search.open
        ? <Finder graph={graph} people={[...graph.values()]} close={search.close} pick={(id) => { bind.mutate(id) }} />
        : <div className="words">
          <Act ref={search.button} sign="edit" className="quiet" disabled={bind.isPending} onClick={search.edit}>
            {member.person_id ? 'Це інша людина' : 'Знайти в дереві'}
          </Act>
          {member.person_id && <Act sign="cancel" className="quiet" disabled={bind.isPending} onClick={() => { bind.mutate(null) }}>Від’єднати від дерева</Act>}
        </div>}
      {bind.isError && <p role="alert">Не вдалося зберегти. Спробуйте ще раз.</p>}
    </Row>
  )
}
