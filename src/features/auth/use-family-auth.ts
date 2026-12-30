import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { getBrowserClient } from './browser-client'

const roleSchema = z.enum(['admin', 'editor', 'viewer'])

function isPasswordLink() {
  const type = new URLSearchParams(window.location.hash.slice(1)).get('type')
  return type === 'invite' || type === 'recovery'
}

async function getMembership(userId: string | undefined) {
  if (!userId) return null
  const { data, error } = await getBrowserClient()
    .from('family_memberships').select('role').eq('user_id', userId).maybeSingle()
  if (error) throw new Error('Не вдалося перевірити доступ.')
  return data === null ? null : roleSchema.parse(data.role)
}

export function useFamilyAuth() {
  const [ready, setReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [passwordSetup, setPasswordSetup] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    try {
      if (isPasswordLink()) setPasswordSetup(true)
      const { data: { subscription } } = getBrowserClient().auth.onAuthStateChange(
        (event, nextSession) => {
          setSession(nextSession)
          if (event === 'PASSWORD_RECOVERY') setPasswordSetup(true)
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
    enabled: ready && userId !== undefined,
    queryFn: () => getMembership(userId),
    retry: false,
  })

  return { ready, session, failed, passwordSetup, setPasswordSetup, membership }
}
