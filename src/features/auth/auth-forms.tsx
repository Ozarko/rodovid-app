import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { z } from 'zod'
import { getBrowserClient } from './browser-client'
import { EmailField, Field, buttonClasses, useFault, useShown, wrongEmail, type EmailProps } from './fields'
import { ForgotPassword } from './forgot'
import { unreached } from './unreached'

const credentials = z.object({ email: z.email(), password: z.string().min(1) })

/** Somebody whose link is spent most likely needs a new one, so that is what they are offered first. */
export function LoginForm({ spentLink = false }: { spentLink?: boolean }) {
  const [forgotPassword, setForgotPassword] = useState(spentLink)
  const [email, setEmail] = useState('')
  return forgotPassword
    ? <ForgotPassword email={email} setEmail={setEmail} onBack={() => { setForgotPassword(false) }} />
    : <EmailPasswordForm email={email} setEmail={setEmail} onForgot={() => { setForgotPassword(true) }} />
}

function EmailPasswordForm({ email, setEmail, onForgot }: EmailProps & { onForgot: () => void }) {
  const [busy, setBusy] = useState(false)
  const { fault, blame, clear } = useFault()
  const { type, toggle } = useShown()
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const parsed = credentials.safeParse({ email: email.trim(), password: new FormData(form).get('password') })
    if (!parsed.success) {
      const unread = parsed.error.issues.some(({ path }) => path[0] === 'email')
      if (unread) blame(form, 'email', wrongEmail)
      else blame(form, 'password', 'Напишіть пароль.')
      return
    }
    setBusy(true)
    clear()
    try {
      const { error } = await getBrowserClient().auth.signInWithPassword(parsed.data)
      if (!error) return
      // The address and the password are never told apart, so nobody learns who has an account.
      blame(form, 'password', error.status === 400 ? 'Пошта або пароль не підходять. Перевірте їх чи відновіть пароль.' : unreached())
    } catch {
      blame(form, 'password', unreached())
    } finally { setBusy(false) }
  }
  return (
    <form className="login mt-6 max-w-md space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
      <EmailField {...{ email, setEmail, fault }} />
      <Field label="Пароль" name="password" fault={fault} aside={toggle} type={type} autoComplete="current-password" />
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Увійти'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={onForgot}>Забули пароль?</button>
    </form>
  )
}
