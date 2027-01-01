import { createFileRoute } from '@tanstack/react-router'
import { Villages } from '#/features/family-ui/AllPlaces'
export const Route = createFileRoute('/ui/places')({ component: Villages })
