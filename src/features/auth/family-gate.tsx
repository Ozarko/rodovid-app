import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Membership } from '../family-ui/member'
import { LoginForm, PasswordSetup } from './auth-forms'
import { getBrowserClient } from './browser-client'
import { useFamilyAuth } from './use-family-auth'
import { JoinForm, useJoinLink } from './join-form'

export function SignOut() {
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

function SignedOut({ invalidPasswordLink }: { invalidPasswordLink: boolean }) {
  return <>
    {invalidPasswordLink && <p role="alert">Посилання недійсне або його термін дії минув. Запросіть нове посилання.</p>}
    <LoginForm />
  </>
}

function JoinGate({ token, onBack }: { token: string; onBack: () => void }) {
  const { ready, session, failed } = useFamilyAuth(false)
  if (!ready) return <p role="status">Завантаження…</p>
  if (failed) return <p role="alert">Авторизація недоступна. Спробуйте пізніше.</p>
  if (session) return <>
    <p>Щоб прийняти запрошення, спочатку вийдіть із поточного акаунта.</p>
    <SignOut />
    <button className="mt-5 block underline" type="button" onClick={onBack}>Повернутися до архіву</button>
  </>
  return <JoinForm token={token} onBack={onBack} />
}

export function FamilyGate({children}:React.PropsWithChildren) {
  const { joinReady, joinToken, discardJoinToken } = useJoinLink()
  if (!joinReady) return <p role="status">Завантаження…</p>
  if (joinToken !== null) return <JoinGate token={joinToken} onBack={discardJoinToken} />
  return <AuthenticatedFamilyGate>{children}</AuthenticatedFamilyGate>
}

function AuthenticatedFamilyGate({children}:React.PropsWithChildren) {
  const queryClient = useQueryClient()
  const { ready, session, failed, invalidPasswordLink, passwordSetup, setPasswordSetup, membership } = useFamilyAuth()
  if (!ready) return <p role="status">Завантаження…</p>
  if (failed) return <p role="alert">Авторизація недоступна. Спробуйте пізніше.</p>
  if (!session) return <SignedOut invalidPasswordLink={invalidPasswordLink} />
  if (passwordSetup) return <PasswordSetup onComplete={() => { setPasswordSetup(false) }} onCancel={async () => {
    const { error } = await getBrowserClient().auth.signOut()
    if (error) throw error
    queryClient.clear()
  }} />
  if (membership.isPending) return <p role="status">Перевіряємо доступ…</p>
  if (membership.isError) return <><p role="alert">Не вдалося перевірити доступ.</p><SignOut /></>
  if (membership.data === null) return <><p role="status">У вас немає активного запрошення до сімейного архіву. Зверніться до адміністратора.</p><SignOut /></>
  return <Membership.Provider key={session.user.id} value={{userId: session.user.id,...membership.data}}>{children}</Membership.Provider>
}
