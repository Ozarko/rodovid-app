import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { listening } from '../../features/outage/watch'
import type { Database } from './database-types'

const configSchema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_'),
})

export function createSupabaseClient() {
  const config = configSchema.parse(import.meta.env)

  return createClient<Database>(config.VITE_SUPABASE_URL, config.VITE_SUPABASE_PUBLISHABLE_KEY, {
    global: { fetch: listening((input, init) => fetch(input, init)) },
  })
}
/** Asks for something nobody gets without signing in. Even a refusal shows that the database is awake. */
export async function knock() {
  const config = configSchema.parse(import.meta.env)
  const url = `${config.VITE_SUPABASE_URL}/rest/v1/family_memberships?select=role&limit=1`
  await listening(fetch)(url, { headers: { apikey: config.VITE_SUPABASE_PUBLISHABLE_KEY }, cache: 'no-store' })
}
