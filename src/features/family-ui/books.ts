import type { Graph } from './graph'

export interface Source {
  id: string
  title: string
  author: string | null
  publication: string | null
  notes: string | null
}
export interface Quote {
  id: string
  page: string | null
  source_text: string | null
  notes: string | null
  source_id: string | null
  person_id: string | null
  family_id: string | null
  events: { kind: string; person_id: string | null; family_id: string | null } | null
}
interface Mention {
  id: string
  name: string
  /** What the record proves about this person: a birth, a marriage. */
  facts: string[]
}
/** One place in a book: a page, a scan or a spoken memory, with everybody it speaks of. */
export interface Entry {
  key: string
  text: string
  scan: string | undefined
  people: Mention[]
}
export interface Book {
  id: string
  name: string
  /** Archive, fund and other numbers one needs to order the book. */
  shelf: string[]
  years: string | undefined
  entries: Entry[]
  people: number
}
export const shelves = ['Метричні книги', 'Акти й свідоцтва', 'Спогади', 'Сімейні речі', 'Інші джерела'] as const
type Shelf = (typeof shelves)[number]

const facts: Record<string, string> = {
  BIRT: 'народження',
  CHR: 'хрещення',
  MARR: 'шлюб',
  DEAT: 'смерть',
  BURI: 'поховання',
  RESI: 'проживання',
}
const signs: [RegExp, Shelf][] = [
  [/спогад|зі слів/i, 'Спогади'],
  [/сімейн\S* документ|надгроб|пам['’ʼ]?ятник|фото/i, 'Сімейні речі'],
  [/метри/i, 'Метричні книги'],
  [/акти|свідоцтв/i, 'Акти й свідоцтва'],
]
export const shelfOf = (title: string): Shelf => signs.find(([sign]) => sign.test(title))?.[1] ?? 'Інші джерела'

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const tidy = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/(\s*,)+/g, ',')
    .replace(/^[\s,.;·]+|[\s,;·]+$/g, '')

const archive = /^(\p{Lu}{3,})\s+((?:\p{Lu}-)?\d[\p{L}\d]*(?:\/[\p{L}\d]+)+)/u
const online = /\s*\((FamilySearch[^)]*)\)/i
const span = /(?<![.\d])(1[5-9]\d\d|20\d\d)(?:\s*[–-]\s*|\s+[ій]\s+)(1[5-9]\d\d|20\d\d)(?!\d)/
const single = /(?<![.\d])(1[5-9]\d\d|20\d\d)(?![\d.]*\d)/
/** Splits a long archive title into what a reader looks for first and what an archivist needs. */
export function titleOf(title: string): Pick<Book, 'name' | 'shelf' | 'years'> {
  const [code] = archive.exec(title) ?? []
  const site = online.exec(title)?.[1]
  const years = (span.exec(title) ?? single.exec(title))?.[0]
  const rest = [code, years].reduce<string>((text, part) => (part ? text.replace(part, '') : text), title)
  const name = tidy(rest.replace(online, '').replace(/метрична книга\s*,/i, ''))
  return { name: capital(name) || title, shelf: [code, site].filter((part) => part !== undefined), years }
}
const address = /https?:\/\/\S+/
/** A page note mixes words with the address of its scan. */
export function pageOf(page: string | null) {
  const scan = address.exec(page ?? '')?.[0].replace(/[.,;)]+$/, '')
  return { text: capital(tidy((page ?? '').replace(address, '')).replace(/\.$/, '')), scan }
}
/** The couple of each family. A marriage belongs to them, not to their children. */
function couples(graph: Graph) {
  const found = new Map<string, string[]>()
  for (const person of graph.values())
    for (const family of person.families)
      if ([...person.partners, ...person.children].some((id) => graph.get(id)?.families.has(family)))
        found.set(family, [...(found.get(family) ?? []), person.id])
  return found
}
function subjects(quote: Quote, pairs: Map<string, string[]>) {
  const person = quote.person_id ?? quote.events?.person_id
  if (person) return [person]
  return pairs.get(quote.family_id ?? quote.events?.family_id ?? '') ?? []
}
const words = (...parts: (string | null)[]) => parts.filter(Boolean).join('. ')
function mention(entry: Entry, id: string, graph: Graph, fact: string | undefined) {
  let one = entry.people.find((known) => known.id === id)
  if (!one) entry.people.push((one = { id, name: graph.get(id)?.display_name ?? 'Невідома людина', facts: [] }))
  if (fact && !one.facts.includes(fact)) one.facts.push(fact)
}
const order = new Intl.Collator('uk', { numeric: true })
function entriesOf(quotes: Quote[], graph: Graph, pairs: Map<string, string[]>) {
  const entries = new Map<string, Entry>()
  for (const quote of quotes) {
    const key = words(quote.page, quote.source_text, quote.notes)
    const { text, scan } = pageOf(quote.page)
    const entry = entries.get(key) ?? { key, text: words(text, quote.source_text, quote.notes), scan, people: [] }
    entries.set(key, entry)
    for (const id of subjects(quote, pairs)) mention(entry, id, graph, facts[quote.events?.kind ?? ''])
  }
  // Described records first: a bare scan says the least.
  return [...entries.values()].sort((a, b) => Number(!a.text) - Number(!b.text) || order.compare(a.text, b.text))
}
export function library(sources: Source[], quotes: Quote[], graph: Graph) {
  const pairs = couples(graph)
  const bySource = new Map<string, Quote[]>()
  for (const quote of quotes) {
    const id = quote.source_id ?? ''
    bySource.set(id, [...(bySource.get(id) ?? []), quote])
  }
  const books = sources.map((source): Book & { on: Shelf } => {
    const entries = entriesOf(bySource.get(source.id) ?? [], graph, pairs)
    const people = new Set(entries.flatMap((entry) => entry.people.map((one) => one.id))).size
    const { shelf, ...title } = titleOf(source.title)
    const extra = [source.author, source.publication, source.notes].filter((part) => !!part) as string[]
    return { id: source.id, ...title, shelf: [...shelf, ...extra], entries, people, on: shelfOf(source.title) }
  })
  const first = (book: Book) => Number(/\d{4}/.exec(book.years ?? '')?.[0] ?? 9999)
  return shelves
    .map((name) => ({
      name,
      books: books.filter((book) => book.on === name).sort((a, b) => first(a) - first(b) || b.people - a.people),
    }))
    .filter((group) => group.books.length)
}
export type Library = ReturnType<typeof library>

const plain = (text: string) => text.toLowerCase().replace(/['’ʼ`]/g, '')
/** Every word has to be found: in the book itself, or in one record together with its people. */
export function search(groups: Library, term: string): Library {
  const words = plain(term).split(/\s+/).filter(Boolean)
  if (!words.length) return groups
  const has = (text: string) => words.every((word) => plain(text).includes(word))
  return groups
    .map((group) => ({
      ...group,
      books: group.books.flatMap((book) => {
        const title = [book.name, book.years, ...book.shelf].join(' ')
        if (has(title)) return [book]
        const entries = book.entries.filter((entry) =>
          has([title, entry.text, ...entry.people.map((one) => one.name)].join(' ')),
        )
        return entries.length ? [{ ...book, entries }] : []
      }),
    }))
    .filter((group) => group.books.length)
}
/** Ukrainian plural: 1 запис, 2 записи, 5 записів. */
export function count(n: number, [one, few, many]: [string, string, string]) {
  const form = new Intl.PluralRules('uk').select(n)
  return `${String(n)} ${form === 'one' ? one : form === 'few' ? few : many}`
}
