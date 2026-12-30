import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { createInvite } from './admin-api'
import type { FamilyPerson } from './admin-api'

interface Props {
  people: FamilyPerson[]
  onChanged: () => void
}

export function InviteForm({ people, onChanged }: Props) {
  const [link, setLink] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const personId = data.get('personId')
    if (typeof personId !== 'string' || !personId) return
    setBusy(true)
    setLink('')
    setMessage('')
    try {
      const result = await createInvite(personId)
      setLink(result.action_link)
      onChanged()
    } catch { setMessage('Не вдалося створити запрошення. Перевірте дані.') }
    finally { setBusy(false) }
  }
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Нове запрошення (24 години)</h3>
      <form className="space-y-3" onSubmit={(event) => { void submit(event) }}>
        <label className="block">Людина у родоводі
          <select className="block w-full rounded border border-line px-2 py-1" name="personId" defaultValue="" required>
            <option value="" disabled>Оберіть людину</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.display_name} ({p.id})</option>)}
          </select>
        </label>
        <button className="rounded border px-3 py-2" type="submit" disabled={busy || people.length === 0}>Створити посилання</button>
      </form>
      {link && <InviteLink link={link} onDismiss={() => { setLink('') }} />}
      <p role="status">{message}</p>
    </section>
  )
}

function InviteLink({ link, onDismiss }: { link: string; onDismiss: () => void }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true) }
    catch { setCopied(false) }
  }
  return (
    <div className="space-y-2 rounded border p-3">
      <p>Одноразове посилання. Запрошена людина сама введе свою електронну пошту. Надсилайте його лише їй.</p>
      <label className="block">Посилання
        <input className="block w-full rounded border px-2 py-1" readOnly value={link} />
      </label>
      <button type="button" className="rounded border px-2 py-1" onClick={() => { void copy() }}>Копіювати</button>
      <button type="button" className="ml-2 rounded border px-2 py-1" onClick={onDismiss}>Приховати</button>
      {copied && <p role="status">Скопійовано.</p>}
    </div>
  )
}
