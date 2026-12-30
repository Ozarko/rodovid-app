import { createSupabaseClient } from '../../integrations/supabase/client'

let client: ReturnType<typeof createSupabaseClient> | undefined

export function getBrowserClient() {
  if (typeof window === 'undefined') throw new Error('Browser authentication only')
  client ??= createSupabaseClient()
  return client
}
