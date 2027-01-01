import { createFileRoute } from '@tanstack/react-router'
import { Storage } from '#/features/admin/Storage'
export const Route = createFileRoute('/ui/admin/storage')({ component: Storage })
