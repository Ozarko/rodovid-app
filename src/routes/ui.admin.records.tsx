import { createFileRoute } from '@tanstack/react-router'
import { Records } from '#/features/family-ui/Manage'
export const Route = createFileRoute('/ui/admin/records')({ component: Records })
