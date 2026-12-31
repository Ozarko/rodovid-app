import { createFileRoute } from '@tanstack/react-router'
import { Account } from '#/features/family-ui/Manage'
export const Route = createFileRoute('/ui/account')({ component: Account })
