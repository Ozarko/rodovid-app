import { createFileRoute } from '@tanstack/react-router'
import { People } from '#/features/admin/People'
export const Route = createFileRoute('/ui/admin/people')({ component: People })
