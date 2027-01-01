import type { CitationRow, EventRow, JsonNode, Projection } from '../gedcom/project-types.ts'

export type Told = Record<string, string | null>
export interface Source {
  id: string
  is: Told
}
export interface Fact {
  id: string
  kind: string
  is: Told
  sources: Source[]
}
/** Everything one version tells about a person, a family or a source. */
export interface Card {
  id: string
  sort: 'person' | 'family' | 'source'
  name: string
  is: Told
  facts: Fact[]
  sources: Source[]
  /** Who belongs to a family, as “role id”. */
  kin: string[]
  pictures: string[]
}
export type Rows = Omit<Projection, 'gedcom_records'>
export type Cards = Map<string, Card>

/** Line breaks and doubled spaces are not a difference. */
export function clean(text: string | null | undefined) {
  const words = (text ?? '').replace(/\s+/g, ' ').trim()
  return words === '' ? null : words
}

const named: Record<string, string> = { TYPE: 'title', ADDR: 'address', CAUS: 'cause', AGE: 'age', QUAY: 'weight' }
const apart = new Set(['DATE', 'PLAC', 'NOTE', 'SOUR', 'OBJE', 'PAGE', 'CONC', 'CONT'])
/** What is written under a place, such as where it lies on a map. */
function spotOf(node: JsonNode | null): Told {
  const place = node?.children.find(({ tag }) => tag === 'PLAC')
  const spot = clean(place?.children.map((child) => wordsOf(child)).join(' '))
  return spot === null ? {} : { spot }
}
/** What is written in a record besides the parts that have their own columns. */
function rest(node: JsonNode | null): Told {
  const is: Told = {}
  for (const child of node?.children ?? []) {
    if (apart.has(child.tag)) continue
    is[named[child.tag] ?? child.tag.toLowerCase()] = clean(wordsOf(child))
  }
  return is
}
function wordsOf(node: JsonNode): string {
  const more = node.children.map((child) => (child.tag === 'CONT' ? '\n' : child.tag === 'CONC' ? '' : ' ') + wordsOf(child))
  return node.value + more.join('')
}
const sourceOf = ({ id, source_id, source_text, page, notes, gedcom_subtree }: CitationRow): Source => ({
  id,
  is: { of: source_id, text: clean(source_text), page: clean(page), note: clean(notes), ...rest(gedcom_subtree) },
})
const factOf = ({ id, kind, date_text, place, notes, gedcom_subtree }: EventRow, sources: Source[]): Fact => ({
  id,
  kind,
  is: {
    date: clean(date_text),
    place: clean(place),
    note: clean(notes),
    value: clean((gedcom_subtree as JsonNode | null)?.value),
    ...spotOf(gedcom_subtree),
    ...rest(gedcom_subtree),
  },
  sources,
})
function groupBy<T>(rows: readonly T[], key: (row: T) => string | null) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const at = key(row)
    if (at !== null) groups.set(at, [...(groups.get(at) ?? []), row])
  }
  return groups
}

export function cardsOf(rows: Rows): Cards {
  const cited = groupBy(rows.citations, (c) => c.event_id ?? c.person_id ?? c.family_id)
  const events = groupBy(rows.events, (e) => e.person_id ?? e.family_id)
  const pictures = groupBy(rows.media_references, (m) => m.person_id ?? m.family_id)
  const kin = groupBy(rows.family_members, (m) => m.family_id)
  const sources = (id: string) => (cited.get(id) ?? []).map(sourceOf)
  const card = (id: string, sort: Card['sort'], name: string, is: Told): Card => ({
    ...{ id, sort, name, is },
    facts: (events.get(id) ?? []).map((event) => factOf(event, sources(event.id))),
    sources: sources(id),
    kin: (kin.get(id) ?? []).map((m) => `${m.role} ${m.person_id}`).sort(),
    pictures: (pictures.get(id) ?? []).map((m) => m.original_reference ?? '').sort(),
  })
  const names = new Map(rows.people.map((p) => [p.id, p.display_name]))
  const couple = (id: string) =>
    (kin.get(id) ?? []).filter((m) => m.role !== 'child').map((m) => names.get(m.person_id) ?? m.person_id).join(' і ')
  return new Map(
    [
      ...rows.people.map((p) => card(p.id, 'person', p.display_name, { name: clean(p.display_name), sex: p.sex, note: clean(p.notes) })),
      ...rows.families.map((f) => card(f.id, 'family', couple(f.id), { note: clean(f.notes) })),
      ...rows.sources.map((s) =>
        card(s.id, 'source', s.title, { title: clean(s.title), author: clean(s.author), publication: clean(s.publication), note: clean(s.notes) })),
    ].map((one) => [one.id, one]),
  )
}
