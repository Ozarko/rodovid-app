import { useQueryClient } from '@tanstack/react-query'
import { AdminPanel } from '../admin/admin-panel'
import { ResearchPanel } from '../research/research-panel'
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
      <Requests />
      <Hidden />
    </article>
  )
}
