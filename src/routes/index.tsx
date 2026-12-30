import { createFileRoute } from '@tanstack/react-router'
import { FamilyGate } from '../features/auth/family-gate'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="page-wrap px-4 py-12">
      <section className="island-shell rounded-3xl p-8">
        <h1 className="display-title text-4xl font-bold">Сімейний архів</h1>
        <p className="mt-4 text-sea-ink-soft">Приватний доступ за запрошенням.</p>
        <FamilyGate />
      </section>
    </main>
  )
}
