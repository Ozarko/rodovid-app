import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/about')({ component: About })

function About() {
  return <main className="page-wrap px-4 py-12"><h1 className="text-3xl font-bold">Про проєкт</h1><p>Приватний сімейний архів. Оригінальний GEDCOM зберігається окремо.</p></main>
}
