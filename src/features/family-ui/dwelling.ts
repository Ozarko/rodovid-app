import { placeInWords } from './chapters.ts'
import { dateInWords, dayOf } from './dates.ts'
import type { Graph } from './graph'
import { yearOf } from './life.ts'
import type { Reading } from './readings'

/** An event of the tree that a record is cited at. */
export interface Happened {
  id: string
  kind: string
  date_text: string | null
  place: string | null
  person_id: string | null
  family_id: string | null
}
interface Said<R> {
  fits: string
  readings: R
}
/** What the record itself says. */
export type Words = Pick<Reading, 'id' | 'translation' | 'reading_details'>
/** One citation with the records that it points at. */
export interface Line<R extends Words = Words> {
  id: string
  person_id: string | null
  family_id: string | null
  events: Happened | null
  citation_readings: Said<R>[]
}
interface Link {
  fits: string
  event: Happened
}

const church = /церкв|парафі|костел|собор|храм|цвинтар/i
const settled = /^(с|м|смт)\. ?\p{L}/u
/** The village without its parish. Whatever else the place says stays, so villages of one name are not taken for one. */
export function villageOf(place: string | null) {
  const parts = (placeInWords(place) ?? '').split(/,\s*/).filter((part) => part && !church.test(part))
  return parts.some((part) => settled.test(part)) ? parts.join(', ') : undefined
}
/** The beginning of a name that stays the same in every case: "Зразківці", "у Зразківцях". */
const stemOf = (word: string) => (word.length > 4 ? word.replace(/ц?[аеєиіїйоуюяь]+$/u, '') : word)
function namedIn(text: string, village: string) {
  const name = /(?:^|\s)с\. ?([^,(]+)/u.exec(village)?.[1]?.trim()
  if (!name) return false
  const words = name.split(/\s+/).map((word) => `${stemOf(word).replace(/[^\p{L}\p{N}'’ʼ-]/gu, '')}\\p{L}{0,4}`)
  return new RegExp(`(?<!\\p{L})${words.join('\\s+')}(?!\\p{L})`, 'u').test(text)
}
const home = /(?<!\p{L})(?:прожива|мешка|живе)[^.;]*/gu
/** Villages that the record of a wedding names. Where it tells of both homes, only these count, and not where the parents came from. */
function villagesIn(text: string, villages: string[]) {
  const homes = text.match(home) ?? []
  const told = homes.length > 1 ? homes.join('. ') : text
  return villages.filter((village) => namedIn(told, village))
}

const steps: Record<string, string> = { BIRT: 'birth', CHR: 'birth', MARR: 'wedding', DEAT: 'death', BURI: 'death' }
const trust = ['yes', 'partly', 'unsure']
const exact = /^(?:ABT (?=\d{1,2} ))?((?:\d{1,2} )?(?:[A-Z]{3} )?\d{4})$/
const someYear = /(?<!\d)1\d{3}(?!\d)/
/** Where the record tells this very date. Undefined when it speaks of another time, or the date is only a guess. */
function toldAt({ date_text }: Happened, text: string) {
  const date = exact.exec((date_text ?? '').toUpperCase().trim())?.[1]
  if (!date) return undefined
  const day = dayOf(date) ?? 0
  const figures = `(?<!\\d)0?${String(day % 100)}\\.0?${String(Math.floor(day / 100) % 100)}\\.${date.slice(-4)}`
  const inFigures = text.search(new RegExp(figures))
  const places = [text.indexOf(dateInWords(date) ?? date), inFigures, text.indexOf(date.slice(-4))]
  return places.find((at) => at >= 0) ?? (someYear.test(text) ? undefined : text.length)
}
const stepOf = ({ kind, person_id, family_id }: Happened) => `${steps[kind] ?? ''} ${person_id ?? family_id ?? ''}`
/**
 * The events a record was written for. It may be cited at others too: a wedding says how old the bride was,
 * and so it stands at her birth, but that is no birth in this house.
 */
export function ownOf(text: string, links: Link[]): Happened[] {
  const found = links.flatMap(({ fits, event }) => {
    const [rank, at] = [trust.indexOf(fits), toldAt(event, text)]
    return steps[event.kind] && rank >= 0 && at !== undefined ? [{ event, rank, at }] : []
  })
  const first = found.sort((a, b) => a.rank - b.rank || a.at - b.at)[0]?.event
  if (!first) return []
  const alike = ({ event }: { event: Happened }) =>
    stepOf(event) === stepOf(first) || (steps[event.kind] === steps[first.kind] && event.date_text === first.date_text)
  return [...new Set(found.filter(alike).map(({ event }) => event))]
}
const whereOf = (events: Happened[]) => events.map(({ place }) => villageOf(place)).find(Boolean)

export const numbersOf = ({ reading_details }: Pick<Words, 'reading_details'>) =>
  reading_details.filter(({ kind }) => kind === 'house').map(({ words }) => words)
const quoted = (number: string) => number.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Whoever read the record was not sure of the number. */
const blurred = (number: string, text: string) =>
  new RegExp(`(?<![\\d/])${quoted(number)}\\]? ?\\[\\?\\]`).test(text)
const helper = /^\s*(?:повитух|хрещен|хресн|свідк|священ)/i
/** The record may say where the midwife lived, and not the family. */
function ofHelper(number: string, text: string) {
  const before = [...text.matchAll(new RegExp(`(?<!\\d)${quoted(number)}(?!\\d)`, 'g'))].map(({ index }) =>
    text.slice(0, index),
  )
  const homes = before.flatMap((words) => /^(.*?)(?:хат|будин|буд)\p{L}*\.?\s*№?\s*$/isu.exec(words)?.[1] ?? [])
  return homes.length > 0 && homes.every((words) => helper.test(words.split(/[.;]\s/).at(-1) ?? ''))
}

/** One birth, wedding or farewell that the records tie to the house, or a record nobody can place for sure. */
export interface Deed<L> {
  key: string
  /** Empty for a record that is not about an event of the tree. */
  event: Happened | undefined
  /** People of the tree, by id. */
  people: string[]
  year: string | undefined
  date: string | undefined
  order: number
  /** Other houses that the same records name. */
  others: string[]
  blurred: boolean
  lines: L[]
}
export interface Dwelling<L> {
  sure: Deed<L>[]
  /** The records name the number, but not surely of this village or of this family. */
  unsure: Deed<L>[]
  /** Other villages where a house had the same number. */
  elsewhere: string[]
}
/** One record with all the citations that point at it. */
interface Paper<L> {
  words: Words
  lines: L[]
  own: Happened[]
  village: string | undefined
}
const linksOf = (lines: Line[], id: string): Link[] =>
  lines.flatMap(({ events, citation_readings }) =>
    citation_readings.flatMap(({ fits, readings }) => (events && readings.id === id ? [{ fits, event: events }] : [])),
  )
function papersOf<L extends Line>(lines: L[], number: string): Paper<L>[] {
  const words = new Map(lines.flatMap((line) => line.citation_readings.map(({ readings }) => [readings.id, readings] as const)))
  return [...words.values()]
    .filter((one) => numbersOf(one).includes(number))
    .map((one) => {
      const cited = lines.flatMap((line) => {
        const said = line.citation_readings.filter(({ readings }) => readings.id === one.id)
        return said.length ? [{ ...line, citation_readings: said }] : []
      })
      const own = ownOf(one.translation, linksOf(lines, one.id))
      return { words: one, lines: cited, own, village: whereOf(own) }
    })
}
function certain({ words: { translation }, own, village }: Paper<Line>, number: string, villages: string[]) {
  if (!village || ofHelper(number, translation)) return false
  // A couple comes from two homes, and the record does not always say whose number it gives.
  return own[0]?.kind !== 'MARR' || villagesIn(translation, villages).every((one) => one === village)
}

/** Founders of every family, in the order the book names them. */
function couplesOf(graph: Graph) {
  const found = new Map<string, string[]>()
  for (const { id, founded } of graph.values())
    for (const [family, place] of founded) {
      const known = found.get(family) ?? []
      found.set(family, place === 'husband' ? [id, ...known] : [...known, id])
    }
  return found
}
type Owner = Pick<Happened, 'person_id' | 'family_id'>
type Owners = (of: Owner) => string[]
function ownersIn(graph: Graph): Owners {
  const couples = couplesOf(graph)
  return ({ person_id, family_id }) =>
    person_id ? (graph.has(person_id) ? [person_id] : []) : (couples.get(family_id ?? '') ?? [])
}
const unique = <T>(all: T[]) => [...new Set(all)]
function near<L>(papers: Paper<L>[], number: string) {
  return {
    others: unique(papers.flatMap(({ words }) => numbersOf(words))).filter((one) => one !== number),
    blurred: papers.every(({ words }) => blurred(number, words.translation)),
    lines: papers.flatMap(({ lines }) => lines),
  }
}
const grouped = <T>(all: T[], keyOf: (one: T) => string) => {
  const groups = new Map<string, T[]>()
  for (const one of all) groups.set(keyOf(one), [...(groups.get(keyOf(one)) ?? []), one])
  return [...groups]
}
/** Everything the records say of one event stands together. */
function deedsOf<L extends Line>(papers: Paper<L>[], number: string, owners: Owners): Deed<L>[] {
  const told = papers.flatMap((paper) => unique(paper.own.map(stepOf)).map((step) => ({ step, paper })))
  return grouped(told, ({ step }) => step).map(([key, all]) => {
    const own = all.flatMap(({ paper }) => paper.own.filter((event) => stepOf(event) === key))
    // A birth is told rather than the baptism, and a death rather than the burial.
    const event = own.find(({ kind }) => !['CHR', 'BURI'].includes(kind)) ?? own[0]
    const date = event?.date_text ?? null
    return {
      ...{ key, event, people: event ? owners(event) : [] },
      ...{ year: yearOf(date), date: dateInWords(date), order: dayOf(date) ?? Infinity },
      ...near(all.map(({ paper }) => paper), number),
    }
  })
}
const opening = /^.{0,60}?(?<!\d)(?:(\d{1,2}) (?:(січ|лют|бер|кві|тра|чер|лип|сер|вер|жов|лис|гру)\p{L}*) |(\d{1,2})\.(\d{1,2})\.)?(1\d{3})(?!\d)/su
const codes: Record<string, string> = { ...{ січ: 'JAN', лют: 'FEB', бер: 'MAR', кві: 'APR', тра: 'MAY', чер: 'JUN' }, ...{ лип: 'JUL', сер: 'AUG', вер: 'SEP', жов: 'OCT', лис: 'NOV', гру: 'DEC' } }
/** The date a record begins with. */
export function dateOf(text: string) {
  const [, day, word = '', dayToo, digits, year] = opening.exec(text) ?? []
  const month = codes[word] ?? Object.values(codes)[Number(digits) - 1]
  return year && [month && (day ?? dayToo), month, year].filter(Boolean).join(' ')
}
/** Records without an event of their own. The same page may have been read twice, so one day stands together. */
function looseOf<L extends Line>(papers: Paper<L>[], number: string, owners: Owners): Deed<L>[] {
  const day = ({ words }: Paper<L>) => dateOf(words.translation) ?? ''
  const keyOf = (paper: Paper<L>) => (/^\d+ /.test(day(paper)) ? day(paper) : paper.words.id)
  return grouped(papers, keyOf).map(([key, all]) => {
    const date = all.map(day).find(Boolean) ?? null
    const lines = all.flatMap((paper) => paper.lines)
    const fitting = lines.filter((line) => line.citation_readings.some(({ fits }) => trust.slice(0, 2).includes(fits)))
    return {
      ...{ key, event: undefined, people: unique(fitting.flatMap((line) => owners(line.events ?? line))) },
      ...{ year: yearOf(date), date: dateInWords(date), order: dayOf(date) ?? Infinity },
      ...near(all, number),
    }
  })
}
const byTime = <L>(deeds: Deed<L>[]) => deeds.sort((a, b) => (a.order === b.order ? 0 : a.order - b.order))

interface Asked {
  village: string
  number: string
  /** Every village of the archive, as `villageOf` names it. */
  villages: string[]
}
/** What the records tell of one house in one village. Nobody who was put away is told of. */
export function dwellingOf<L extends Line>(graph: Graph, lines: L[], { village, number, villages }: Asked): Dwelling<L> {
  const owners = ownersIn(graph)
  const papers = papersOf(lines.filter((line) => owners(line.events ?? line).length), number)
  const sure = papers.filter((paper) => certain(paper, number, villages))
  const rest = papers
    .filter((paper) => !sure.includes(paper))
    .filter((paper) => paper.village === village || namedIn(paper.words.translation, village))
  const here = sure.filter((paper) => paper.village === village)
  const collator = new Intl.Collator('uk')
  return {
    sure: byTime(deedsOf(here, number, owners)),
    unsure: byTime([
      ...deedsOf(rest.filter(({ own }) => own.length), number, owners),
      ...looseOf(rest.filter(({ own }) => !own.length), number, owners),
    ]),
    elsewhere: unique(sure.flatMap((paper) => paper.village ?? [])).filter((one) => one !== village).sort(collator.compare),
  }
}
type Cited = Pick<Line, 'citation_readings'> & { event_id: string | null }
/** The village of every record that names a house, as far as the events of one person tell it. */
export function doorsOf(events: (Omit<Happened, 'person_id'>)[], refs: Cited[]) {
  const known = new Map(events.map((event) => [event.id, { ...event, person_id: null }]))
  const lines = refs.map((row) => ({ ...row, id: '', person_id: null, family_id: null, events: known.get(row.event_id ?? '') ?? null }))
  const doors = new Map<string, string>()
  for (const { readings } of refs.flatMap((row) => row.citation_readings)) {
    const village = numbersOf(readings).length ? whereOf(ownOf(readings.translation, linksOf(lines, readings.id))) : undefined
    if (village) doors.set(readings.id, village)
  }
  return doors
}
