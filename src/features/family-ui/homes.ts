import { dateInWords, dayOf } from './dates.ts'

/** Somewhere a person lived. Either year may be unknown. */
export interface Address {
  id: string
  address: string
  from_date: string | null
  to_date: string | null
  /** Only the village or the town is told: a living relative lives there now. */
  short?: boolean
}
const start = ({ from_date, to_date }: Address) => dayOf(from_date) ?? dayOf(to_date) ?? Infinity
/** Homes in the order they followed one another. Those without years come last. */
export const inTime = <T extends Address>(all: T[]) =>
  [...all].sort((a, b) => (start(a) === start(b) ? a.address.localeCompare(b.address, 'uk') : start(a) - start(b)))

const words = (date: string | null | undefined) => dateInWords(date ?? null) ?? date
/** "1950 – 1972", "з 1950" or "до 1972". */
export function yearsAt(from_date: string | null | undefined, to_date: string | null | undefined) {
  const [from, to] = [words(from_date), words(to_date)]
  if (from && to) return `${from} – ${to}`
  if (from) return `з ${from}`
  return to ? `до ${to}` : ''
}
