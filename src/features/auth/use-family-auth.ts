import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { getBrowserClient } from './browser-client'

const membershipSchema = z.object({
  role: z.enum(['admin', 'editor', 'viewer']),
  person_id: z.string().nullable(),
})

function isPasswordLink() {
  const type = new URLSearchParams(window.location.hash.slice(1)).get('type')
  return type === 'invite' || type === 'recovery'
}

async function claimMembership() {
  const { data, error } = await getBrowserClient().rpc('claim_family_invitation')
  if (error?.code === '42501') return null
  if (error) throw new Error('Не вдалося підтвердити запрошення.')
  const rows = z.array(membershipSchema).parse(data)
  return rows[0] ?? null
}

async function getMembership(userId: string | undefined) {
  if (!userId) return null
  const { data, error } = await getBrowserClient()
    .from('family_memberships').select('role, person_id').eq('user_id', userId).maybeSingle()
  if (error) throw new Error('Не вдалося перевірити доступ.')
  return data === null ? claimMembership() : membershipSchema.parse(data)
}

export function useFamilyAuth(checkMembership = true) {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [passwordSetup, setPasswordSetup] = useState(false)
  const [failed, setFailed] = useState(false)
  const [invalidPasswordLink, setInvalidPasswordLink] = useState(false)

  useEffect(() => {
    try {
      const passwordLink = isPasswordLink()
      const linkFailed = new URLSearchParams(window.location.hash.slice(1)).has('error')
      if (passwordLink && !linkFailed) setPasswordSetup(true)
      if (linkFailed) setInvalidPasswordLink(true)
      const { data: { subscription } } = getBrowserClient().auth.onAuthStateChange(
        (event, nextSession) => {
          setSession(nextSession)
          if (event === 'PASSWORD_RECOVERY') setPasswordSetup(true)
          if (event === 'INITIAL_SESSION' && !nextSession && passwordLink) {
            setPasswordSetup(false)
            setInvalidPasswordLink(true)
          }
          if (nextSession) setInvalidPasswordLink(false)
          if (event === 'SIGNED_OUT') setPasswordSetup(false)
          setReady(true)
        },
      )
      return () => { subscription.unsubscribe() }
    } catch {
      setFailed(true)
      setReady(true)
    }
  }, [])

  const userId = session?.user.id
  const membership = useQuery({
    queryKey: ['family-membership', userId],
    enabled: checkMembership && ready && userId !== undefined && !passwordSetup,
    queryFn: () => getMembership(userId),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  return { ready, session, failed, invalidPasswordLink, passwordSetup, setPasswordSetup, membership }
}
