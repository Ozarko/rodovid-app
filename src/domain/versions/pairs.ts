import type { Fact, Source, Told } from './cards.ts'

export interface Pairs<T> {
  both: [was: T, now: T][]
  gone: T[]
  added: T[]
}
/** From 0 (another thing) to 1 (the same words). */
type Likeness<T> = (was: T, now: T) => number
const enough = 0.5

/** The closest go together first. Order and numbering mean nothing, because both change when a line is added. */
export function pair<T>(was: readonly T[], now: readonly T[], like: Likeness<T>): Pairs<T> {
  const found = was.flatMap((a) => now.map((b) => ({ a, b, close: like(a, b) }))).filter(({ close }) => close >= enough)
  found.sort((one, other) => other.close - one.close)
  const taken = new Set<T>()
  const both: [T, T][] = []
  for (const { a, b } of found) {
    if (taken.has(a) || taken.has(b)) continue
    taken.add(a).add(b)
    both.push([a, b])
  }
  return { both, gone: was.filter((a) => !taken.has(a)), added: now.filter((b) => !taken.has(b)) }
}

export function same(a: Told, b: Told) {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => (a[key] ?? null) === (b[key] ?? null))
}
const wordsIn = (text: string) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
export function alike(a: string | null | undefined, b: string | null | undefined) {
  const [one, other] = [wordsIn(a ?? ''), wordsIn(b ?? '')]
  if (!one.size && !other.size) return 1
  return (2 * [...one].filter((word) => other.has(word)).length) / (one.size + other.size)
}

/** These happen once, so two records of one are about the same thing whatever they say. */
export const once = new Set(['BIRT', 'DEAT', 'BURI', 'CHR', 'MARR'])
const told = ({ is }: Fact) => [is.value, is.title, is.address, is.cause, is.note].filter(Boolean).join(' ')
const even = (a: string | null | undefined, b: string | null | undefined) => (a ?? null) === (b ?? null)
export const factsAlike: Likeness<Fact> = (was, now) => {
  if (was.kind !== now.kind) return 0
  if (same(was.is, now.is)) return 1
  const close =
    (even(was.is.date, now.is.date) ? 0.45 : 0) + (even(was.is.place, now.is.place) ? 0.1 : 0) + 0.4 * alike(told(was), told(now))
  return once.has(was.kind) ? Math.max(enough, close) : close
}
/** An address added to a page does not make it another page. */
const bare = (text: string | null | undefined) => text?.replace(/https?:\/\/[^\s;,]+/g, '')
const addresses = (text: string | null | undefined): string[] => text?.match(/https?:\/\/[^\s;,]+/g) ?? []
export const sourcesAlike: Likeness<Source> = (was, now) => {
  if (same(was.is, now.is)) return 1
  const words = alike(bare(was.is.page ?? was.is.text), bare(now.is.page ?? now.is.text))
  const linked = addresses(was.is.page).some((link) => addresses(now.is.page).includes(link))
  if (linked) return 0.6 + 0.3 * words
  return even(was.is.of, now.is.of) && was.is.page ? 0.9 * words : 0
}
