import { createFileRoute } from '@tanstack/react-router'
import { House } from '#/features/family-ui/House'
export const Route = createFileRoute('/ui/house/$village/$number')({ component: House })
