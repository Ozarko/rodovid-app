import { createFileRoute } from '@tanstack/react-router'
import { lazy, Suspense } from 'react'

const Catalog = import.meta.env.DEV
  ? lazy(async () => ({ default: (await import('#/features/family-ui/Catalog')).Catalog }))
  : null
export const Route = createFileRoute('/design-system')({
  component: () => Catalog && <Suspense><Catalog /></Suspense>,
})
