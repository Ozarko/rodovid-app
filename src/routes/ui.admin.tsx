import { createFileRoute } from '@tanstack/react-router'
import { Admin } from '#/features/family-ui/Manage'
export const Route = createFileRoute('/ui/admin')({ component: Admin })
