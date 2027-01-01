import { z } from 'zod'

/** Decimal units: the limit is never thought to be larger than it is, so a warning comes early rather than late. */
const MB = 1_000_000
const GB = 1000 * MB
/** What the free plan allows. The database does not know which plan it is on, so the page says where this is from. */
export const limits = {
  source: 'https://supabase.com/pricing',
  checkedOn: '2027-01-01',
  database: 500 * MB,
  files: GB,
  oneFile: 50 * MB,
  traffic: 5 * GB,
  cachedTraffic: 5 * GB,
  activeInMonth: 50_000,
  functionCalls: 500_000,
  logs: GB,
  /** From this part of a limit on it is time to act. */
  tight: 0.8,
}

const whole = z.number().nonnegative()
export const overviewSchema = z.object({
  database_bytes: whole,
  buckets: z.array(
    z.object({
      ...{ id: z.string(), files: whole, bytes: whole, unsized: whole },
      ...{ month_bytes: whole.optional(), since: z.string().nullish() },
    }),
  ),
  accounts: whole,
  members: whole,
  without_access: whole,
  signed_in_this_month: whole,
  /** What follows is known once the migration usage_over_time has been applied. */
  signed_in_30_days: whole.optional(),
  database_days: z.array(z.object({ day: z.string(), bytes: whole })).optional(),
  read_only: z.boolean().optional(),
})
export type Overview = z.infer<typeof overviewSchema>

const number = new Intl.NumberFormat('uk', { maximumFractionDigits: 1 })
const round = new Intl.NumberFormat('uk', { maximumFractionDigits: 0 })
export const inNumbers = (n: number) => round.format(n)
/** A size the way people say it. */
export function sizeOf(bytes: number) {
  if (bytes >= 999.5 * MB) return `${number.format(bytes / GB)} ГБ`
  if (bytes >= 10 * MB) return `${round.format(bytes / MB)} МБ`
  return bytes >= MB / 10 ? `${number.format(bytes / MB)} МБ` : 'менше 0,1 МБ'
}

/** From here on a space is worth a word. */
const NOTICED = 0.7
export interface Space {
  key: 'files' | 'database'
  name: string
  used: number
  limit: number
}
export const spacesOf = ({ buckets, database_bytes }: Overview): Space[] => [
  { key: 'files', name: 'Файли', used: buckets.reduce((sum, { bytes }) => sum + bytes, 0), limit: limits.files },
  { key: 'database', name: 'База', used: database_bytes, limit: limits.database },
]
export const isTight = ({ used, limit }: Space) => used >= limits.tight * limit
export const isNoticed = ({ used, limit }: Space) => used >= NOTICED * limit
export const spaceInWords = ({ name, used, limit }: Space) => `${name}: ${sizeOf(used)} із ${sizeOf(limit)}`
