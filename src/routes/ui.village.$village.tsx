import { createFileRoute } from '@tanstack/react-router'
import { Village } from '#/features/family-ui/Village'
export const Route = createFileRoute('/ui/village/$village')({ component: Village })
