import { createFileRoute } from '@tanstack/react-router'
import { Frame } from '#/features/family-ui/Frame'
import { Gone } from '#/features/outage/Outage'
export const Route = createFileRoute('/ui')({ component: Frame, notFoundComponent: Gone })
