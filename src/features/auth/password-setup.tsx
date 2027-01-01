import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { z } from 'zod'
import { getBrowserClient } from './browser-client'
import { Field, buttonClasses, useFault, useShown, type Fault } from './fields'
import { unreached } from './unreached'

const written = z.object({ password: z.string(), confirmation: z.string() })

/** What is wrong with the two passwords as they are written. */
function check(password: string, confirmation: string): Fault | undefined {
  if (password.length < 12) return { at: 'password', text: 'Пароль закороткий: потрібно щонайменше 12 символів.' }
  if (password !== confirmation) return { at: 'confirmation', text: 'Паролі не збігаються. Напишіть другий ще раз.' }
  return undefined
}
function refused({ code, status }: { code?: string | undefined; status?: number | undefined }) {
  if (code === 'same_password') return 'Це ваш теперішній пароль. Придумайте інший.'
  if (code === 'weak_password') return 'Такий пароль легко вгадати. Придумайте інший.'
  if (!status || status >= 500) return unreached()
  return 'Не вдалося зберегти пароль: посилання вже не діє. Поверніться до входу й попросіть нове, через «Забули пароль?».'
}

interface SetupProps {
  /** Where somebody who has just been invited stands in the tree. */
  welcome: string | undefined
  /** The password is kept. */
  onSaved: () => void
  onComplete: () => void
  onCancel: () => Promise<void>
}
export function PasswordSetup({ welcome: told, onSaved, onComplete, onCancel }: SetupProps) {
  const [welcome] = useState(told)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const { fault, blame, clear } = useFault()
  const [message, setMessage] = useState('')
  const { type, toggle } = useShown()
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const { password, confirmation } = written.parse(Object.fromEntries(new FormData(form)))
    const wrong = check(password, confirmation)
    if (wrong) { blame(form, wrong.at, wrong.text); return }
    setBusy(true)
    clear()
    try {
      const { error } = await getBrowserClient().auth.updateUser({ password })
      if (error) blame(form, 'password', refused(error))
      else {
        onSaved()
        setSaved(true)
      }
    } catch {
      blame(form, 'password', unreached())
    } finally { setBusy(false) }
  }
  async function cancel() {
    setBusy(true)
    setMessage('')
    try { await onCancel() }
    catch { setMessage('Не вдалося вийти. Спробуйте ще раз.') }
    finally { setBusy(false) }
  }
  if (saved) return <Saved invited={welcome !== undefined} onComplete={onComplete} />
  return (
    <form className="mt-6 max-w-md space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
      <h2 className="text-lg font-semibold">{welcome === undefined ? 'Новий пароль' : 'Вітаємо вдома'}</h2>
      {welcome && <p>Ваше місце в дереві: <strong>{welcome}</strong>.</p>}
      {welcome !== undefined && <p>Придумайте пароль, щоб повертатися сюди, коли захочете.</p>}
      <Field label="Пароль, від 12 символів" name="password" fault={fault} aside={toggle} type={type} autoComplete="new-password" required />
      <Field label="Той самий пароль ще раз" name="confirmation" fault={fault} type={type} autoComplete="new-password" required />
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Зберегти пароль'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={() => { void cancel() }}>Скасувати й повернутися до входу</button>
      <p role="alert">{message}</p>
    </form>
  )
}

function Saved({ invited, onComplete }: { invited: boolean; onComplete: () => void }) {
  return (
    <div className="sent mt-6 max-w-md">
      <h2 className="text-lg font-semibold" tabIndex={-1} ref={(title) => { title?.focus() }}>{invited ? 'Пароль збережено' : 'Пароль змінено'}</h2>
      <p>Ви вже ввійшли. Наступного разу входьте своєю поштою й цим паролем.</p>
      <div className="ways">
        <button className="onward" type="button" onClick={onComplete}>Відкрити дерево</button>
      </div>
    </div>
  )
}
