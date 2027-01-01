import { useQueryClient } from '@tanstack/react-query'
import { AdminPanel } from '../admin/admin-panel'
import { ResearchPanel } from '../research/research-panel'
import { Hidden } from './Hidden'
import { useMember } from './member'
import { Notice } from './Notice'
import { Requests } from './Requests'
import { Smooth } from './Smooth'
import './story.css'

export function Admin({ research = false }: { research?: boolean }) {
  const { role, userId } = useMember()
  const cache = useQueryClient()
  if (role !== 'admin') return (
      <Notice title="Керування">Ця сторінка лише для адміністратора родинного архіву.</Notice>
    )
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
      <h1>Керування</h1>
      <Requests />
      <AdminPanel userId={userId} />
      <Hidden />
    </article>
  )
}
