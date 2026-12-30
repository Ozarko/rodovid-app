import { useState } from 'react'
import { ResearchPreview } from './research-preview'
import { ResearchQueue } from './research-queue'

export function ResearchPanel({ onApplied }: { onApplied?: () => void }) {
  const [refresh, setRefresh] = useState(0)
  function changed(applied = false) {
    setRefresh((value) => value + 1)
    if (applied) onApplied?.()
  }
  return (
    <section className="mt-8 space-y-5 border-t border-line pt-5">
      <h2 className="text-xl font-bold">Оновлення родоводу</h2>
      <ResearchPreview onStaged={() => { changed() }} />
      <ResearchQueue refresh={refresh} onChanged={changed} />
    </section>
  )
}

