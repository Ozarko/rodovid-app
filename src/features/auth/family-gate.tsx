import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { LoginForm, PasswordSetup } from './auth-forms'
import { getBrowserClient } from './browser-client'
import { useFamilyAuth } from './use-family-auth'

function SignOut() {
  const queryClient = useQueryClient()
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  async function signOut() {
    setFailed(false)
    setBusy(true)
    try {
      const { error } = await getBrowserClient().auth.signOut()
      if (error) setFailed(true)
      else queryClient.clear()
    } catch { setFailed(true) }
    finally { setBusy(false) }
  }
  return (
    <>
      <button type="button" disabled={busy} onClick={() => { void signOut() }} className="mt-5 rounded-lg border border-line px-4 py-2">Вийти</button>
      {failed && <p role="alert">Не вдалося вийти. Спробуйте ще раз.</p>}
    </>
  )
}

export function FamilyGate() {
  const { ready, session, failed, passwordSetup, setPasswordSetup, membership } = useFamilyAuth()
  if (!ready) return <p role="status">Завантаження…</p>
  if (failed) return <p role="alert">Авторизація недоступна. Спробуйте пізніше.</p>
  if (!session) return <LoginForm />
  if (passwordSetup) return <PasswordSetup onComplete={() => { setPasswordSetup(false) }} />
  if (membership.isPending) return <p role="status">Перевіряємо доступ…</p>
  if (membership.isError) return <><p role="alert">Не вдалося перевірити доступ.</p><SignOut /></>
  if (membership.data === null) return <><p role="status">У вас немає доступу до сімейного архіву. Зверніться до адміністратора.</p><SignOut /></>
  return (
    <div className="mt-6">
      <p>Ви увійшли до сімейного архіву.</p>
      <p className="mt-2">Дані родоводу ще не імпортовано.</p>
      <SignOut />
    </div>
  )
}
