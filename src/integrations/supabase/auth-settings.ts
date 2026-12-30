import { z } from 'zod'

const configSchema = z.object({
  VITE_SUPABASE_URL: z.url(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_'),
})
const settingsSchema = z.object({ disable_signup: z.boolean() })

export async function requireInvitationOnly() {
  const config = configSchema.parse(import.meta.env)
  const response = await fetch(config.VITE_SUPABASE_URL + '/auth/v1/settings', {
    headers: { apikey: config.VITE_SUPABASE_PUBLISHABLE_KEY },
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Не вдалося перевірити налаштування авторизації.')
  const result: unknown = await response.json()
  if (!settingsSchema.parse(result).disable_signup) {
    throw new Error('Вимкніть самореєстрацію в Supabase Auth перед завантаженням даних.')
  }
}
