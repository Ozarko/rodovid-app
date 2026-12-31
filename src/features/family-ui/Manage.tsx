import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { AdminPanel } from '../admin/admin-panel'
import { ResearchPanel } from '../research/research-panel'
import { useGraph } from './data'
import { Hidden } from './Hidden'
import { useMember } from './member'
import { Requests } from './Requests'
import { Smooth } from './Smooth'
import './story.css'

export function Admin({ research = false }: { research?: boolean }) {
  const { role, userId } = useMember()
  const cache = useQueryClient()
  if (role !== 'admin') return <p>Доступ лише для адміністратора</p>
  if (research)
    return (
      <ResearchPanel
        onApplied={() => {
          void cache.invalidateQueries()
        }}
      />
    )
  return (
    <article className="story" data-frame>
      <Smooth />
      <AdminPanel userId={userId} />
      <Requests review />
      <Hidden />
    </article>
  )
}
const roles = {
  admin: 'Ви адміністратор: змінюєте архів і перевіряєте правки інших.',
  editor: 'Ви редактор: пропонуєте правки, адміністратор їх перевіряє.',
  viewer: 'Ви читаєте архів і пропонуєте правки, адміністратор їх перевіряє.',
}
export function Account() {
  const { role, person_id } = useMember()
  const { data } = useGraph()
  const person = data?.get(person_id ?? '')
  return (
    <article className="story" data-frame>
      <Smooth />
      <header className="hello">
        <h1>Акаунт</h1>
        <p>{roles[role]}</p>
        {person && (
          <p>
            У дереві ви{' '}
            <Link to="/ui/person/$id" params={{ id: person.id }}>
              {person.display_name}
            </Link>
          </p>
        )}
        {data && !person && <p>Вас ще не прив’язано до людини в дереві. Попросіть адміністратора.</p>}
      </header>
      <Requests />
    </article>
  )
}
