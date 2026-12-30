import { useQuery, useQueryClient } from '@tanstack/react-query'
import { listInvites, listMembers, listPeople } from './admin-api'
import { InviteList, MemberList } from './admin-lists'
import { InviteForm } from './invite-form'
import { ResearchPanel } from '../research/research-panel'

export function AdminPanel({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  const invites = useQuery({ queryKey: ['family-admin', userId, 'invites'], queryFn: listInvites, retry: false })
  const members = useQuery({ queryKey: ['family-admin', userId, 'members'], queryFn: listMembers, retry: false })
  const people = useQuery({ queryKey: ['family-admin', userId, 'people'], queryFn: listPeople, retry: false })
  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['family-admin'] })
    void queryClient.invalidateQueries({ queryKey: ['family-membership'] })
  }

  return (
    <section className="mt-8 space-y-5 border-t border-line pt-5">
      <h2 className="text-xl font-bold">Панель адміністратора</h2>
      {[invites, members, people].some((query) => query.isPending) && <p role="status">Завантаження…</p>}
      {[invites, members, people].some((query) => query.isError) && <p role="alert">Не вдалося отримати частину даних адміністратора.</p>}
      {people.data && <InviteForm people={people.data} onChanged={refresh} />}
      {invites.data && <InviteList invitations={invites.data} onChanged={refresh} />}
      {members.data && people.data && <MemberList members={members.data} people={people.data} onChanged={refresh} />}
      <ResearchPanel onApplied={refresh} />
    </section>
  )
}
