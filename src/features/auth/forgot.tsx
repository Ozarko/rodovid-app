import { useEffect, useState } from 'react'
import type { SubmitEvent } from 'react'
import { z } from 'zod'
import { getBrowserClient } from './browser-client'
import { EmailField, buttonClasses, useFault, wrongEmail, type EmailProps } from './fields'
import { unreached } from './unreached'

/** A second letter to the same address is refused for a minute. */
const pause = 60
/** When each address was last written to, also while somebody goes back to change it. */
const sent = new Map<string, number>()
const left = (email: string) => Math.max(0, Math.ceil(pause - (Date.now() - (sent.get(email) ?? 0)) / 1000))

function passwordResetRedirect() {
  return window.location.origin === 'http://localhost:3000' ? 'http://localhost:3000/' : 'https://ozarko.github.io/rodovid-app/'
}
/**
 * Asks for the letter, and tells only whether the question got through. Any other answer may depend on
 * who has an account here, so it is never shown.
 */
async function send(email: string) {
  try {
    const { error } = await getBrowserClient().auth.resetPasswordForEmail(email, { redirectTo: passwordResetRedirect() })
    if (error?.name === 'AuthRetryableFetchError' && !error.status) return false
  } catch {
    return false
  }
  sent.set(email, Date.now())
  return true
}

function useCountdown(email: string) {
  const [seconds, setSeconds] = useState(() => left(email))
  const waiting = seconds > 0
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => { setSeconds(left(email)) }, 500)
    return () => { clearInterval(timer) }
  }, [email, waiting])
  return { seconds, restart: () => { setSeconds(left(email)) } }
}

interface SentProps {
  email: string
  onChange: () => void
  onBack: () => void
}
function Sent({ email, onChange, onBack }: SentProps) {
  const { seconds, restart } = useCountdown(email)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function again() {
    setBusy(true)
    setMessage('')
    setMessage((await send(email)) ? 'Надіслано ще раз. Дійсне лише посилання з останнього листа.' : unreached())
    restart()
    setBusy(false)
  }
  return (
    <div className="sent mt-6 max-w-md">
      <h2 className="text-lg font-semibold" tabIndex={-1} ref={(title) => { title?.focus() }}>Лист надіслано</h2>
      <p>Він піде на <strong>{email}</strong>, якщо ця адреса є в архіві.</p>
      <ol>
        <li>Відкрийте лист «Новий пароль до «Родоводу»».</li>
        <li>Натисніть у ньому «Встановити пароль».</li>
        <li>Придумайте новий пароль і збережіть його.</li>
      </ol>
      <p>Листа немає кілька хвилин? Гляньте у «Спам» і перевірте адресу.</p>
      <p role="status">{message}</p>
      <div className="ways">
        <button type="button" disabled={busy || seconds > 0} onClick={() => { void again() }}>{seconds > 0 ? `Надіслати ще раз за ${String(seconds)} с` : 'Надіслати ще раз'}</button>
        <button className="underline" type="button" disabled={busy} onClick={onChange}>Змінити адресу</button>
        <button className="underline" type="button" disabled={busy} onClick={onBack}>Повернутися до входу</button>
      </div>
    </div>
  )
}

export function ForgotPassword({ email, setEmail, onBack }: EmailProps & { onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [to, setTo] = useState('')
  const { fault, blame, clear } = useFault()
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const parsed = z.email().safeParse(email.trim().toLowerCase())
    if (!parsed.success) { blame(form, 'email', wrongEmail); return }
    clear()
    setBusy(true)
    const done = left(parsed.data) > 0 || (await send(parsed.data))
    setBusy(false)
    if (done) setTo(parsed.data)
    else blame(form, 'email', unreached())
  }
  if (to) return <Sent email={to} onChange={() => { setTo('') }} onBack={onBack} />
  return (
    <form className="mt-6 max-w-md space-y-4" noValidate onSubmit={(event) => { void submit(event) }}>
      <h2 className="text-lg font-semibold">Новий пароль</h2>
      <p>Напишіть свою пошту, і туди прийде посилання, за яким задають новий пароль.</p>
      <EmailField {...{ email, setEmail, fault }} />
      <button className={buttonClasses} type="submit" disabled={busy}>{busy ? 'Зачекайте…' : 'Надіслати посилання'}</button>
      <button className="block underline" type="button" disabled={busy} onClick={onBack}>Повернутися до входу</button>
    </form>
  )
}
