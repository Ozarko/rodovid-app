import { ageAtDeath, agesAtWedding } from './claims.ts'
import { dayOf } from './dates.ts'

/** Where a record gives another age than the tree, or than another record. Nobody says here who is right. */
export interface Differing {
  event: string
  kind: string
  year: string
  reading: string
  years: number
  expected: string
  /** The other record the age was counted from. Without it the age was counted from the birth in the tree. */
  other?: { kind: string; year: string; reading: string } | undefined
}
interface Happened {
  id: string
  kind: string
  date_text: string | null
  family_id: string | null
}
export interface Cited {
  event_id: string | null
  citation_readings: { fits: string; readings: { id: string; translation: string } }[]
}
export interface Subject {
  name: string
  events: Happened[]
  rows: Cited[]
  partner: (family: string | null) => string | undefined
}
/** A span of days, each written as a number the way `dayOf` does it: 18900203. */
interface Span {
  from: number
  to: number
  /** The tree itself says "about". */
  near?: number
}
interface Seen {
  event: Happened
  day: number
  reading: string
  years: number
}
const year = 10_000
/**
 * Ages were rounded, and counted by the year that had begun, so a year or two apart is a habit and not a doubt.
 * In this archive 22 of 25 ages with a known birthday are at most a year off. Three years is the first step past the habit.
 */
const apart = 3
/** From thirty on a full ten is mostly a guess: "forty" is said of anybody close to it. */
const apartWhenRound = 5
const tolerance = (years: number) => (years >= 30 && years % 10 === 0 ? apartWhenRound : apart)

/** When somebody was born, as far as the tree knows. "Before" and "after" bind nothing. */
function bornIn(date: string): Span | undefined {
  const text = date.replace(/@#[^@]*@/g, ' ').trim().toUpperCase()
  const [, first, second] = /^BET\s+(.*?)\s+AND\s+(.*)$/.exec(text) ?? []
  const from = dayOf(first ?? text)
  const to = dayOf(second ?? text)
  if (!from || !to || /^(BEF|AFT|FROM|TO)\b/.test(text)) return undefined
  const start = Math.floor(from / year) * year
  if (/^(ABT|CAL|EST)\b/.test(text)) return { from: start - year, to: start + 2 * year, near: start }
  const whole = second !== undefined || from % 100 === 0
  return { from, to: whole ? Math.floor(to / year) * year + year : from }
}
/** How old one born in this span could be on that day. */
const ageOn = (day: number, { from, to }: Span) => ({
  least: Math.floor((day - to) / year),
  most: Math.floor((day - from) / year),
})
/** When somebody was born, by the age a record gives them. */
const bornBy = ({ day, years }: Seen): Span => ({ from: day - (Math.floor(years) + 1) * year + 1, to: day - Math.floor(years) * year })

function gapOf({ day, years }: Seen, born: Span) {
  const { least, most } = ageOn(day, born)
  return Math.max(0, least - Math.floor(years), Math.floor(years) - most)
}
function inWords(day: number, born: Span) {
  if (born.near) return `близько ${String(Math.floor((day - born.near) / year))}`
  const { least, most } = ageOn(day, born)
  if (least === most) return String(least)
  return most - least === 1 ? `${String(least)} або ${String(most)}` : `від ${String(least)} до ${String(most)}`
}
/** A record that does not name the very day of the event may be about another one. */
function tellsOf(text: string, day: number) {
  const numbers = new Set((text.match(/\d+/g) ?? []).map(Number))
  return day % 100 > 0 && numbers.has(day % 100) && numbers.has(Math.floor(day / year))
}
function ageIn(text: string, event: Happened, { name, partner }: Subject) {
  if (event.kind !== 'MARR') return ageAtDeath(text, name)
  const other = partner(event.family_id)
  return other && agesAtWedding(text, [name, other])?.[0]
}
const telling = new Set(['MARR', 'DEAT', 'BURI'])
const trusted = new Set(['yes', 'partly'])
function seenAt(event: Happened, subject: Subject): Seen[] {
  const day = /^\d/.test(event.date_text ?? '') && telling.has(event.kind) ? dayOf(event.date_text) : undefined
  if (!day) return []
  return subject.rows
    .filter(({ event_id }) => event_id === event.id)
    .flatMap((row) => row.citation_readings)
    .filter(({ fits, readings }) => trusted.has(fits) && tellsOf(readings.translation, day))
    .flatMap(({ readings: { id, translation } }) => {
      const years = ageIn(translation, event, subject)
      return years ? [{ event, day, reading: id, years }] : []
    })
}
/** Every age the records give this person, in the order of the years. One record counts once. */
function agesOf(subject: Subject): Seen[] {
  const all = subject.events.flatMap((event) => seenAt(event, subject)).sort((a, b) => a.day - b.day)
  return all.filter((one, i) => all.findIndex(({ reading }) => reading === one.reading) === i)
}
const yearIn = (day: number) => String(Math.floor(day / year))
function differing(one: Seen, born: Span, other?: Seen): Differing {
  const { event, day, reading, years } = one
  return {
    ...{ event: event.id, kind: event.kind, year: yearIn(day), reading, years, expected: inWords(day, born) },
    other: other && { kind: other.event.kind, year: yearIn(other.day), reading: other.reading },
  }
}
/** What the records say of a person's age against the tree. If the tree agrees, the two records furthest apart. */
export function differencesOf(subject: Subject): Differing[] {
  const ages = agesOf(subject)
  const born = bornIn(subject.events.find(({ kind, date_text }) => kind === 'BIRT' && date_text)?.date_text ?? '')
  const against = born ? ages.filter((one) => gapOf(one, born) >= tolerance(one.years)) : []
  if (born && against.length) return against.map((one) => differing(one, born))
  const pairs = ages
    .flatMap((one, i) => ages.slice(0, i).map((other) => ({ one, other, gap: gapOf(one, bornBy(other)) })))
    .filter(({ one, other, gap }) => gap >= Math.max(tolerance(one.years), tolerance(other.years)))
    .sort((a, b) => b.gap - a.gap)
  return pairs.slice(0, 1).map(({ one, other }) => differing(one, bornBy(other), other))
}
const records: Record<string, string> = { MARR: 'записі про шлюб', DEAT: 'записі про смерть', BURI: 'записі про поховання' }
/** A number never parts from its word at the end of a line. */
const whole = (text: string) => text.replace(/ /g, '\u00a0')
const plural = new Intl.PluralRules('uk')
function yearsInWords(years: number) {
  const full = Math.floor(years)
  if (years > full) return `${String(full)}${years - full === 0.5 ? '½' : ''} року`
  const form = plural.select(full)
  return `${String(full)} ${form === 'one' ? 'рік' : form === 'few' ? 'роки' : 'років'}`
}
/** The sentence in parts, because the records named in it can be opened. */
export function toldOf({ kind, years, expected, other }: Differing) {
  const counted = expected.startsWith('близько') ? 'за приблизною датою народження' : 'за датою народження'
  return {
    record: records[kind] ?? 'записі',
    claim: `${whole(yearsInWords(years))}, ${other ? 'за віком у' : counted}`,
    other: other && `${records[other.kind] ?? 'записі'} ${other.year} року`,
    expected: whole(`виходить ${expected}.`),
  }
}
