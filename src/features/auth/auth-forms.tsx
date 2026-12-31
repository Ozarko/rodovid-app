import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { z } from 'zod'
import { getBrowserClient } from './browser-client'

const credentials = z.object({ email: z.email(), password: z.string().min(1) })
const newPassword = z.string().min(12)
const inputClasses = 'w-full rounded-lg border border-line bg-white/10 px-3 py-2'
const buttonClasses = 'rounded-lg border border-line bg-white/10 px-4 py-2 font-semibold'

const resetMessage = 'Якщо для цієї адреси є акаунт, на пошту надійде посилання. Перевірте також спам або спробуйте пізніше.'

function passwordResetRedirect() {
  return window.location.origin === 'http://localhost:3000'
    ? 'http://localhost:3000/'
    : 'https://ozarko.github.io/rodovid-app/'
}

function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const parsed = z.email().safeParse(data.get('email'))
    if (!parsed.success) { setMessage('Перевірте електронну пошту.'); return }
    setBusy(true)
    setMessage('')
    try {
      await getBrowserClient().auth.resetPasswordForEmail(parsed.data, {
        redirectTo: passwordResetRedirect(),
      })
    } catch {
      // Give the same response for every address and request outcome.
    } finally {
      setMessage(resetMessage)
      setBusy(false)
    }
  }
  return (
    <form className="mt-6 max-w-md space-y-4" onSubmit={(event) => { void submit(event) }}>
      <h2 className="text-lg font-semibold">Відновлення пароля</h2>
      <label className="block">Електронна пошта
        <input className={inputClasses} name="email" type="email" autoComplete="email" required />
      </label>
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Надіслати посилання'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={onBack}>Повернутися до входу</button>
      <p role="status">{message}</p>
    </form>
  )
}

export function LoginForm() {
  const [forgotPassword, setForgotPassword] = useState(false)
  return forgotPassword
    ? <ForgotPasswordForm onBack={() => { setForgotPassword(false) }} />
    : <EmailPasswordForm onForgot={() => { setForgotPassword(true) }} />
}

function EmailPasswordForm({ onForgot }: { onForgot: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const parsed = credentials.safeParse({ email: data.get('email'), password: data.get('password') })
    if (!parsed.success) { setMessage('Перевірте адресу та пароль.'); return }
    setBusy(true)
    setMessage('')
    try {
      const { error } = await getBrowserClient().auth.signInWithPassword(parsed.data)
      if (error) setMessage('Не вдалося увійти. Перевірте дані.')
    } catch {
      setMessage('Не вдалося з’єднатися. Спробуйте ще раз.')
    } finally { setBusy(false) }
  }
  return (
    <form className="login mt-6 max-w-md space-y-4" onSubmit={(event) => { void submit(event) }}>
      <label className="block">Електронна пошта
        <input className={inputClasses} name="email" type="email" autoComplete="email" required />
      </label>
      <label className="block">Пароль
        <input className={inputClasses} name="password" type="password" autoComplete="current-password" required />
      </label>
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Увійти'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={onForgot}>Забули пароль?</button>
      <p role="status">{message}</p>
    </form>
  )
}

export function PasswordSetup({ onComplete, onCancel }: { onComplete: () => void; onCancel: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const parsed = newPassword.safeParse(data.get('password'))
    if (!parsed.success || parsed.data !== data.get('confirmation')) {
      setMessage('Пароль має містити щонайменше 12 символів; обидва поля мають збігатися.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const { error } = await getBrowserClient().auth.updateUser({ password: parsed.data })
      if (error) setMessage('Не вдалося встановити пароль. Спробуйте нове запрошення або відновлення пароля.')
      else onComplete()
    } catch {
      setMessage('Не вдалося з’єднатися. Спробуйте ще раз.')
    } finally { setBusy(false) }
  }
  async function cancel() {
    setBusy(true)
    setMessage('')
    try { await onCancel() }
    catch { setMessage('Не вдалося вийти. Спробуйте ще раз.') }
    finally { setBusy(false) }
  }
  return (
    <form className="mt-6 max-w-md space-y-4" onSubmit={(event) => { void submit(event) }}>
      <h2 className="text-lg font-semibold">Встановіть пароль</h2>
      <label className="block">Новий пароль
        <input className={inputClasses} name="password" type="password" minLength={12} autoComplete="new-password" required />
      </label>
      <label className="block">Підтвердіть пароль
        <input className={inputClasses} name="confirmation" type="password" minLength={12} autoComplete="new-password" required />
      </label>
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Зберегти пароль'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={() => { void cancel() }}>Скасувати й повернутися до входу</button>
      <p role="status">{message}</p>
    </form>
  )
}
