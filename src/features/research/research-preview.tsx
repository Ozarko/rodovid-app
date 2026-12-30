import { useRef, useState } from 'react'
import { previewFile, stagePreview } from './research-api'
import type { Preview } from './research-model'
import { ResearchSummary, actionClass } from './research-summary'

export function ResearchPreview({ onStaged }: { onStaged: () => void }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  async function prepare(file: File | undefined) {
    setPreview(null)
    setMessage('')
    if (!file) return
    setBusy(true)
    try { setPreview(await previewFile(file)) }
    catch { setMessage('Не вдалося підготувати попередній перегляд. Перевірте GEDCOM (UTF-8), розмір файлу, зʼєднання і наявність попереднього прийнятого імпорту.') }
    finally { setBusy(false) }
  }
  async function stage() {
    if (!preview || busy) return
    setBusy(true)
    setMessage('')
    try {
      await stagePreview(preview)
      setPreview(null)
      if (fileInput.current) fileInput.current.value = ''
      setMessage('Чернетку імпорту збережено. Дані родоводу не змінено.')
      onStaged()
    } catch { setMessage('Не вдалося зберегти чернетку. Перевірте чергу перед повтором і створіть новий перегляд, якщо змінилася база.') }
    finally { setBusy(false) }
  }
  return (
    <section className="space-y-3 rounded border border-line p-3">
      <h3 className="text-lg font-semibold">1. Перевірити новий GEDCOM</h3>
      <p>Файл аналізується у вашому браузері. Його вміст передається у приватну чергу лише після натискання «Зберегти чернетку».</p>
      <label className="block space-y-2">
        <span className="font-semibold">Файл GEDCOM (UTF-8, до 16 МіБ)</span>
        <input ref={fileInput} type="file" accept=".ged,.gedcom" disabled={busy} className="block min-h-11 w-full"
          onChange={(event) => { void prepare(event.currentTarget.files?.[0]) }} />
      </label>
      {busy && <p role="status">Обробка…</p>}
      {preview && <PreviewDetail preview={preview} busy={busy} onStage={() => { void stage() }} />}
      <p role="status">{message}</p>
    </section>
  )
}

function PreviewDetail({ preview, busy, onStage }: { preview: Preview; busy: boolean; onStage: () => void }) {
  return (
    <div className="space-y-3">
      <p className="break-all font-semibold">{preview.sourceName}</p>
      <p>Записів GEDCOM: {preview.projection.gedcom_records.length}. {preview.baseImportId ? 'Порівняння з прийнятою версією.' : 'Перший імпорт.'}</p>
      <ResearchSummary summary={preview.plan} />
      <p>Чернетка не змінює дерево. Конфлікти потрібно виправити в новому кандидатові, перш ніж затверджувати.</p>
      <button type="button" className={actionClass + ' w-full'} disabled={busy} onClick={onStage}>Зберегти чернетку</button>
    </div>
  )
}

