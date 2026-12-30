import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  return (
    <main className="page-wrap px-4 py-12">
      <section className="island-shell rounded-3xl p-8">
        <h1 className="display-title text-4xl font-bold">Родовід Озарків</h1>
        <p className="mt-4 text-sea-ink-soft">Новий застосунок для сімейного дерева, архівних документів та досліджень. Дані ще не імпортовані.</p>
      </section>
    </main>
  )
}
