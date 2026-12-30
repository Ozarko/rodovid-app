import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { Database } from './database-types'

const configSchema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_'),
})

export function createSupabaseClient() {
  const config = configSchema.parse(import.meta.env)

  return createClient<Database>(config.VITE_SUPABASE_URL, config.VITE_SUPABASE_PUBLISHABLE_KEY)
}
