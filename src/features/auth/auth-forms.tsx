import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { z } from 'zod'
import { getBrowserClient } from './browser-client'
import { watch } from '../outage/watch'
import { words } from '../outage/words'

const credentials = z.object({ email: z.email(), password: z.string().min(1) })
const newPassword = z.string().min(12)
const inputClasses = 'w-full rounded-lg border border-line bg-white/10 px-3 py-2'
const buttonClasses = 'rounded-lg border border-line bg-white/10 px-4 py-2 font-semibold'

const wrongEmail = 'Перевірте електронну пошту, наприклад name@example.com.'
/** Why signing in did not work, when it is not the password. */
function unreached() {
  const { outage } = watch.now()
  return outage ? `${words[outage].title}. ${words[outage].text}` : 'Не вдалося з’єднатися. Перевірте інтернет і спробуйте ще раз.'
}
const resetMessage = 'Якщо для цієї адреси є акаунт, на пошту надійде посилання. Перевірте також спам або спробуйте пізніше.'

function passwordResetRedirect() {
  return window.location.origin === 'http://localhost:3000'
    ? 'http://localhost:3000/'
    : 'https://ozarko.github.io/rodovid-app/'
}

/** Puts the cursor where something is missing. */
function attend(form: HTMLFormElement, name: string) {
  form.querySelector<HTMLElement>(`[name=${name}]`)?.focus()
}
interface EmailProps {
  email: string
  setEmail: (email: string) => void
}
/** The address is written once, also when the password turns out to be forgotten. */
function EmailField({ email, setEmail }: EmailProps) {
  return (
    <label className="block">Електронна пошта
      <input className={inputClasses} name="email" type="email" autoComplete="email" value={email} onChange={({ target }) => { setEmail(target.value) }} />
    </label>
  )
}

function ForgotPasswordForm({ email, setEmail, onBack }: EmailProps & { onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = z.email().safeParse(email.trim())
    if (!parsed.success) { setMessage(wrongEmail); attend(event.currentTarget, 'email'); return }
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
    <form className="mt-6 max-w-md space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
      <h2 className="text-lg font-semibold">Відновлення пароля</h2>
      <EmailField email={email} setEmail={setEmail} />
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Надіслати посилання'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={onBack}>Повернутися до входу</button>
      <p role="status">{message}</p>
    </form>
  )
}

export function LoginForm() {
  const [forgotPassword, setForgotPassword] = useState(false)
  const [email, setEmail] = useState('')
  return forgotPassword
    ? <ForgotPasswordForm email={email} setEmail={setEmail} onBack={() => { setForgotPassword(false) }} />
    : <EmailPasswordForm email={email} setEmail={setEmail} onForgot={() => { setForgotPassword(true) }} />
}

function EmailPasswordForm({ email, setEmail, onForgot }: EmailProps & { onForgot: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const parsed = credentials.safeParse({ email: email.trim(), password: new FormData(form).get('password') })
    if (!parsed.success) {
      const unread = parsed.error.issues.some(({ path }) => path[0] === 'email')
      setMessage(unread ? wrongEmail : 'Напишіть пароль.')
      attend(form, unread ? 'email' : 'password')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const { error } = await getBrowserClient().auth.signInWithPassword(parsed.data)
      if (!error) return
      // The address and the password are never told apart, so nobody learns who has an account.
      setMessage(error.status === 400 ? 'Пошта або пароль не підходять. Перевірте їх чи відновіть пароль.' : unreached())
    } catch {
      setMessage(unreached())
    } finally { setBusy(false) }
  }
  return (
    <form className="login mt-6 max-w-md space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
      <EmailField email={email} setEmail={setEmail} />
      <label className="block">Пароль
        <input className={inputClasses} name="password" type="password" autoComplete="current-password" />
      </label>
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Увійти'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={onForgot}>Забули пароль?</button>
      <p role="status">{message}</p>
    </form>
  )
}

interface SetupProps {
  /** Where somebody who has just been invited stands in the tree. */
  welcome: string | undefined
  onComplete: () => void
  onCancel: () => Promise<void>
}
export function PasswordSetup({ welcome, onComplete, onCancel }: SetupProps) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const parsed = newPassword.safeParse(data.get('password'))
    if (!parsed.success) {
      setMessage('Пароль закороткий: потрібно щонайменше 12 символів.')
      attend(event.currentTarget, 'password')
      return
    }
    if (parsed.data !== data.get('confirmation')) {
      setMessage('Паролі не збігаються. Напишіть другий ще раз.')
      attend(event.currentTarget, 'confirmation')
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
    <form className="mt-6 max-w-md space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
      <h2 className="text-lg font-semibold">{welcome === undefined ? 'Встановіть пароль' : 'Вітаємо вдома'}</h2>
      {welcome && <p>Ваше місце в дереві: <strong>{welcome}</strong>.</p>}
      {welcome !== undefined && <p>Придумайте пароль, щоб повертатися сюди, коли захочете.</p>}
      <label className="block">Новий пароль, від 12 символів
        <input className={inputClasses} name="password" type="password" minLength={12} autoComplete="new-password" required />
      </label>
      <label className="block">Той самий пароль ще раз
        <input className={inputClasses} name="confirmation" type="password" minLength={12} autoComplete="new-password" required />
      </label>
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Зберегти пароль'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={() => { void cancel() }}>Скасувати й повернутися до входу</button>
      <p role="status">{message}</p>
    </form>
  )
}
