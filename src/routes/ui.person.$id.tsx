import { createFileRoute } from '@tanstack/react-router'
import { Profile } from '#/features/family-ui/Profile'
export const Route = createFileRoute('/ui/person/$id')({ component: Profile })
