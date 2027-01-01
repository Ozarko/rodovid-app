import { count } from '../family-ui/books.ts'
import { isTight, sizeOf, spacesOf, type Overview, type Space } from './limits.ts'

const day = 24 * 60 * 60 * 1000
/** So much was added in so many days. */
export interface Growth {
  bytes: number
  days: number
}
/** Younger than this, and the first import would be taken for the usual pace. */
const MONTH = 30
const WEEK = 7
const age = (date: string, now: Date) => Math.floor((now.getTime() - Date.parse(date)) / day)

function ofFiles({ buckets }: Overview, now: Date): Growth | undefined {
  const since = buckets.flatMap((one) => one.since ?? [])
  // Without the dates of every bucket nothing can be said of them together.
  if (!since.length || buckets.some((one) => one.month_bytes === undefined)) return undefined
  if (Math.max(...since.map((date) => age(date, now))) < MONTH) return undefined
  return { bytes: buckets.reduce((sum, one) => sum + (one.month_bytes ?? 0), 0), days: MONTH }
}
/** From the latest measure that is a month old, or from the oldest one while there is none. */
function ofDatabase({ database_days = [], database_bytes }: Overview, now: Date): Growth | undefined {
  const past = database_days
    .map((one) => ({ bytes: one.bytes, days: age(one.day, now) }))
    .filter(({ days }) => days >= WEEK)
    .sort((a, b) => a.days - b.days)
  const from = past.find(({ days }) => days >= MONTH) ?? past.at(-1)
  return from && { bytes: database_bytes - from.bytes, days: from.days }
}
/** How many days the rest of the room lasts at this pace. Undefined means that nothing runs out. */
export function daysLeft({ used, limit }: Space, growth: Growth | undefined) {
  if (!growth || growth.bytes < SMALL || used >= limit) return undefined
  return (limit - used) / (growth.bytes / growth.days)
}
const SMALL = 100_000
const YEAR = 365

export function lasting(days: number) {
  if (days < 1) return 'менше ніж день'
  if (days < 60) return count(Math.floor(days), ['день', 'дні', 'днів'])
  if (days < 2 * YEAR) return count(Math.round(days / 30.4), ['місяць', 'місяці', 'місяців'])
  return count(Math.floor(days / YEAR), ['рік', 'роки', 'років'])
}
function pace({ bytes, days }: Growth, left: number | undefined) {
  const span = `За ${count(days, ['день', 'дні', 'днів'])}`
  if (bytes <= -SMALL) return `${span} стало менше на ${sizeOf(-bytes)}.`
  if (bytes < SMALL) return `${span} майже не змінилося.`
  const grown = `${span} +${sizeOf(bytes)}.`
  if (left === undefined) return grown
  if (left > 10 * YEAR) return `${grown} Такими темпами місця вистачить більш як на 10 років.`
  return `${grown} Такими темпами місця вистачить приблизно на ${lasting(left)}.`
}

export interface Room extends Space {
  /** Days until it is full, when that can be told. */
  left?: number | undefined
  /** How fast it fills, in words. */
  pace: string
}
/** Every space with its pace. What cannot be counted honestly is said so. */
export function roomsOf(overview: Overview, now: Date): Room[] {
  const growth = { files: ofFiles(overview, now), database: ofDatabase(overview, now) }
  return spacesOf(overview).map((space) => {
    const grown = growth[space.key]
    const left = daysLeft(space, grown)
    return { ...space, left, pace: grown ? pace(grown, left) : 'Темпи поки не порахувати: замало днів спостереження.' }
  })
}

const SOON = 90
export const endsSoon = ({ left }: { left?: number | undefined }) => left !== undefined && left < SOON
const isOver = ({ used, limit }: Space) => used >= limit
const share = ({ used, limit }: Space) => `${String(Math.floor((used / limit) * 100))} %`
const taken = (rooms: Room[]) =>
  rooms.map((room) => `${room.key === 'files' ? 'файли займають' : 'база займає'} ${share(room)} межі`).join(', ')

/** Whether it all still fits, in one sentence. The worst comes first. */
export function verdict(rooms: Room[], readOnly = false) {
  if (readOnly) return 'Зараз ні: база працює лише для читання, тож зберегти нічого не вийде.'
  const over = rooms.filter(isOver)
  if (over.length) return `Ні, межу перевищено: ${taken(over)}.`
  const tight = rooms.filter(isTight)
  if (tight.length) return `Поки вкладаєтеся, але місця лишилося мало: ${taken(tight)}.`
  const [first] = rooms.filter(endsSoon).sort((a, b) => (a.left ?? 0) - (b.left ?? 0))
  if (first?.left !== undefined)
    return `Поки вкладаєтеся, але ${first.key === 'files' ? 'файлам' : 'базі'} місця вистачить приблизно на ${lasting(first.left)}.`
  return `Так, вкладаєтеся: ${taken(rooms)}.`
}
