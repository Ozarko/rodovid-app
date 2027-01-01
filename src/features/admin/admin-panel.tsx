import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useGraph } from '../family-ui/data'
import { listInvites, listMembers } from './admin-api'
import type { FamilyInvite, FamilyMember } from './admin-api'
import type { Graph } from '../family-ui/graph'
import { InviteList, isOpen, MemberList } from './admin-lists'
import { InviteForm } from './invite-form'
import './admin.css'

interface PartProps {
  graph: Graph
  invites: FamilyInvite[] | undefined
  members: FamilyMember[] | undefined
  refresh: () => void
}
function Invitations({ graph, invites, members = [], refresh, failed }: PartProps & { failed: boolean }) {
  // Nobody is asked twice: an account or an invitation that still works is enough.
  const taken = new Set([
    ...members.flatMap(({ person_id }) => person_id ?? []),
    ...(invites ?? []).filter(isOpen).map(({ person_id }) => person_id),
  ])
  return (
    <section data-divide>
      <h2>Запрошення</h2>
      <InviteForm graph={graph} taken={taken} onChanged={refresh} />
      {failed && <p role="alert">Не вдалося прочитати запрошення. Оновіть сторінку.</p>}
      {invites && <InviteList graph={graph} invitations={invites} onChanged={refresh} />}
    </section>
  )
}
function Readers({ graph, invites = [], members, refresh, me, failed }: PartProps & { me: string; failed: boolean }) {
  return (
    <section data-divide>
      <h2>Хто читає архів</h2>
      {failed && <p role="alert">Не вдалося прочитати учасників. Оновіть сторінку.</p>}
      {members && <MemberList graph={graph} members={members} invitations={invites} me={me} onChanged={refresh} />}
    </section>
  )
}
/** Who reads the archive, and who is on the way to it. */
export function AdminPanel({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const graph = useGraph().data
  const invites = useQuery({ queryKey: ['family-admin', userId, 'invites'], queryFn: listInvites, retry: false })
  const members = useQuery({ queryKey: ['family-admin', userId, 'members'], queryFn: listMembers, retry: false })
  if (!graph || invites.isPending || members.isPending) return <p role="status">Завантаження…</p>
  const told = {
    graph,
    invites: invites.data,
    members: members.data,
    refresh: () => {
      for (const key of ['family-admin', 'family-membership', 'authors']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
  }
  return (
    <>
      <Invitations {...told} failed={invites.isError} />
      <Readers {...told} me={userId} failed={members.isError} />
    </>
  )
}
