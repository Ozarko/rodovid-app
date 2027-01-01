import type { Card, Cards, Fact } from '../../domain/versions/cards.ts'
import { newFlaws } from '../../domain/versions/soundness.ts'
import { spanOf } from '../../domain/versions/when.ts'
import { titleOf } from './books.ts'
import { kinds } from './chapters.ts'
import type { Graph, Node } from './graph.ts'
import type { Mention } from './ledger.ts'
import { inWords, type Changes, type Proposal } from './proposal.ts'

export interface Happened {
  id: string
  kind: string
  person_id: string | null
  family_id: string | null
  date_text: string | null
  place: string | null
  notes: string | null
  title: string | null
  region: string | null
}
/** What the tree holds at this moment about the person and the closest of them. */
export interface Ground {
  graph: Graph
  person: Node
  about: { display_name: string; notes: string | null }
  events: Happened[]
  addresses: { id: string; address: string; from_date: string | null; to_date: string | null }[]
  mentions: Mention[]
}
/** stop: it can no longer be carried out. look: worth a second look. good: nothing against it. */
export interface Finding {
  tone: 'stop' | 'look' | 'good'
  say: string
}
type Edit = Extract<Proposal, { kind: 'edit' }>['changes']
type Relative = Extract<Proposal, { kind: 'relative' }>['changes']
type Changed = Edit['events'][number]
const look = (say: string): Finding => ({ tone: 'look', say })
const stop = (say: string): Finding => ({ tone: 'stop', say })

/** Everyone whose dates can speak against a change: parents, partners, children, brothers and sisters. */
export function closeTo(graph: Graph, person: Node) {
  const siblings = [...person.parents].flatMap((id) => [...(graph.get(id)?.children ?? [])])
  const people = [...new Set([person.id, ...person.parents, ...person.partners, ...person.children, ...siblings])]
  return { people: people.sort(), families: [...person.families].sort() }
}
const factOf = (one: { id: string; kind: string; date?: string | null | undefined; title?: string | null | undefined }): Fact => ({
  ...{ id: one.id, kind: one.kind, sources: [] },
  is: { date: one.date ?? null, title: one.title ?? null },
})
const cardOf = (id: string, sort: Card['sort'], name: string, more: Partial<Card> = {}): Card => ({
  ...{ id, sort, name, is: {}, facts: [], sources: [], kin: [], pictures: [] },
  ...more,
})
/** A small copy of the tree, on which a change is tried before anybody approves it. */
function copyOf({ graph, person, events }: Ground): Cards {
  const { people, families } = closeTo(graph, person)
  const facts = (owner: 'person_id' | 'family_id', id: string) =>
    events.filter((one) => one[owner] === id).map((one) => factOf({ ...one, date: one.date_text }))
  const members = (family: string) =>
    [...graph.values()].filter((one) => one.families.has(family)).map((one) => `${one.founded.get(family) ?? 'child'} ${one.id}`)
  return new Map([
    ...people.map((id) => [id, cardOf(id, 'person', graph.get(id)?.display_name ?? id, { facts: facts('person_id', id) })] as const),
    ...families.map((id) => [id, cardOf(id, 'family', id, { facts: facts('family_id', id), kin: members(id) })] as const),
  ])
}
function put(cards: Cards, owner: string, change: (facts: Fact[]) => Fact[]) {
  const card = cards.get(owner)
  if (card) cards.set(owner, { ...card, facts: change(card.facts) })
}
function withEdit(cards: Cards, { events }: Edit, person: string) {
  events.forEach(({ id, kind, family_id, to, remove }, i) => {
    if (!id) {
      const fact = factOf({ id: `new ${String(i)}`, kind, date: to?.date_text, title: to?.title })
      put(cards, kind === 'MARR' ? (family_id ?? '') : person, (facts) => [...facts, fact])
      return
    }
    for (const owner of cards.keys()) {
      put(cards, owner, (facts) =>
        facts.flatMap((one) => (one.id !== id ? one : remove ? [] : factOf({ id, kind, date: to?.date_text, title: to?.title }))),
      )
    }
  })
}
/** One word, for links are written as a role and a name parted by a space. */
const newcomer = 'newcomer'
const seat = { father: 'husband', mother: 'wife', child: 'child', sibling: 'child' } as const
function kinOf({ link, sex, partner_id }: Relative, { graph, person }: Ground) {
  const place = (one: Node | undefined) => (one?.sex === 'F' ? 'wife' : 'husband')
  const mine = `${place(person)} ${person.id}`
  if (link === 'spouse') return [`${sex === 'F' ? 'wife' : 'husband'} ${newcomer}`, mine]
  if (link === 'child') {
    return [`child ${newcomer}`, mine, ...(partner_id ? [`${place(graph.get(partner_id))} ${partner_id}`] : [])]
  }
  return [`${seat[link]} ${newcomer}`, `child ${person.id}`]
}
function withRelative(cards: Cards, changes: Relative, ground: Ground) {
  const facts = changes.events.map(({ kind, date_text }, i) => factOf({ id: `new ${String(i)}`, kind, date: date_text }))
  const wedding = (one: Fact) => one.kind === 'MARR'
  cards.set(newcomer, cardOf(newcomer, 'person', changes.name, { facts: facts.filter((one) => !wedding(one)) }))
  const family = cards.get(changes.family_id ?? '') ?? cardOf('new family', 'family', '')
  const kin = [...new Set([...family.kin, ...kinOf(changes, ground)])]
  cards.set(family.id, { ...family, kin, facts: [...family.facts, ...facts.filter(wedding)] })
}
const months = 'JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC'
const inOwnWords = (say: string) =>
  say
    .replace(new RegExp(`\\b(?:\\d{1,2} )?(?:${months}) \\d{4}\\b`, 'g'), (date) => inWords(date))
    .replace(/\b[A-Z]{3,4}\b/g, (kind) => kinds[kind] ?? kind)
/** These rules speak of a whole version of the research, not of one change. */
const elsewhere = new Set(['alone', 'double', 'lost-kin', 'lost-source'])
function impossible(proposal: Proposal, ground: Ground): Finding[] {
  const [was, now] = [copyOf(ground), copyOf(ground)]
  if (proposal.kind === 'edit') withEdit(now, proposal.changes, ground.person.id)
  if (proposal.kind === 'relative') withRelative(now, proposal.changes, ground)
  // Vows in church and a signature at the registry are two records of one wedding.
  const twice = (code: string, say: string) => code === 'two-of-one' && say.includes('MARR')
  const flaws = newFlaws(was, now).filter(({ code, say }) => !elsewhere.has(code) && !twice(code, say))
  return [...new Set(flaws.map(({ say }) => inOwnWords(say)))].map((say) => look(`${say}.`))
}

const same = (one?: string | null, other?: string | null) => (one ?? '') === (other ?? '')
const quoted = (value?: string | null) => (value ? `«${value}»` : 'порожньо')
const told = [
  ['title', 'назва'],
  ['date_text', 'дата'],
  ['place', 'місце'],
  ['notes', 'нотатка'],
  ['region', 'історія краю'],
] as const
const nameOf = ({ kind, was, to }: Changed) => was?.title ?? to?.title ?? kinds[kind] ?? kind
function movedEvent(change: Changed, events: Happened[]): Finding[] {
  if (!change.id) return []
  const now = events.find(({ id }) => id === change.id)
  if (!now) return [stop(`${nameOf(change)}: цієї події в дереві вже немає.`)]
  return told.flatMap(([key, word]) =>
    same(now[key], change.was?.[key])
      ? []
      : stop(`${nameOf(change)}, ${word}: зараз у дереві ${quoted(key === 'date_text' ? inWords(now[key]) : now[key])}.`),
  )
}
/** The record must still be what the author saw. Otherwise the database refuses the change. */
function moved({ person, events, addresses }: Edit, ground: Ground): Finding[] {
  const fields = [
    ['Ім’я', person?.display_name, ground.about.display_name],
    ['Про людину', person?.notes, ground.about.notes],
  ] as const
  return [
    ...fields.flatMap(([what, pair, now]) => (!pair || same(pair.was, now) ? [] : stop(`${what}: зараз у дереві ${quoted(now)}.`))),
    ...events.flatMap((change) => movedEvent(change, ground.events)),
    ...addresses.flatMap(({ id, was }) => {
      const now = ground.addresses.find((one) => one.id === id)
      if (!id || (now && same(now.address, was?.address) && same(now.from_date, was?.from_date) && same(now.to_date, was?.to_date))) return []
      return stop(now ? `Адреса: зараз у дереві ${quoted(now.address)}.` : 'Цієї адреси в дереві вже немає.')
    }),
  ]
}

const sourcesOf = (id: string, mentions: Mention[]) => [
  ...new Set(
    mentions
      .filter(({ event_id }) => event_id === id)
      .map(({ sources, page }) => [titleOf(sources?.title ?? '').name, page].filter(Boolean).join(', '))
      .filter(Boolean),
  ),
]
/** How a new date stands to the one already told. */
function dateAgainst(was: string | null | undefined, to: string): Verdict {
  const [before, after] = [spanOf(was), spanOf(to)]
  if (!before || !after) return { tone: 'look', how: 'змінюють дату' }
  if (after.from >= before.from && after.to <= before.to) return { tone: 'good', how: 'нова дата уточнює ту, що вже є' }
  const apart = after.to < before.from || after.from > before.to
  return { tone: 'look', how: apart ? 'нова дата суперечить тій, що вже є' : 'нова дата не така точна, як та, що вже є, або виходить за її межі' }
}
type Verdict = Pick<Finding, 'tone'> & { how: string }
/** What the change does to a record as it stands now, which may not be what its author saw. A record with a source is not changed in silence. */
function done({ remove, to }: Changed, now: Happened, proven: boolean): Verdict | undefined {
  const told = (how: string): Verdict | undefined => (proven ? { tone: 'look', how } : undefined)
  if (remove) return told('подію хочуть видалити')
  const { date_text: before, place: here } = now
  const { date_text: after, place: there } = to ?? {}
  if (same(before, after)) return same(here, there) ? undefined : told('змінюють місце')
  if (!after) return { tone: 'look', how: 'дату прибирають' }
  return before ? dateAgainst(before, after) : told('додають дату')
}
function againstSources(change: Changed, { events, mentions }: Ground): Finding[] {
  // A new event was never told before, so there is nothing to speak against.
  const now = events.find(({ id }) => id === change.id)
  if (!now) return []
  const sources = sourcesOf(now.id, mentions)
  const verdict = done(change, now, sources.length > 0)
  if (!verdict) return []
  const proof = sources.length ? ` Запис має джерело: ${sources.join('; ')}` : ''
  return [{ tone: verdict.tone, say: `${nameOf(change)}: ${verdict.how}.${proof}` }]
}
/** A date the checks cannot read, or one that has not come yet. */
function strange(date: string | null | undefined, today: Date): Finding[] {
  if (!date) return []
  const [span, now] = [spanOf(date), spanOf(String(today.getFullYear()))]
  if (!span) return [look(`Дату «${date}» не вдалося перевірити.`)]
  return now && Number.isFinite(span.from) && span.from > now.to ? [look(`${inWords(date)}: ця дата ще не настала.`)] : []
}
const plain = (name: string) => name.toLocaleLowerCase('uk').replace(/[’'`]/g, '').replace(/\s+/g, ' ').trim()
function namesakes({ name }: Changes<'relative'>, graph: Graph, years: (id: string) => string | undefined): Finding[] {
  const twins = [...graph.values()].filter((one) => plain(one.display_name) === plain(name))
  if (!twins.length) return []
  const list = twins.slice(0, 5).map(({ id, display_name }) => [display_name, years(id)].filter(Boolean).join(', '))
  return [look(`У дереві вже є людина з таким ім’ям: ${list.join('; ')}${twins.length > 5 ? ' та інші' : ''}.`)]
}

/** Everything that speaks for or against a change, the gravest first. */
export function findingsOf(proposal: Proposal, ground: Ground, years: (id: string) => string | undefined, today = new Date()): Finding[] {
  if (proposal.kind !== 'edit' && proposal.kind !== 'relative') return []
  const dates = proposal.changes.events.map((one) => ('to' in one ? one.to?.date_text : 'date_text' in one ? one.date_text : undefined))
  const found = [
    ...(proposal.kind === 'edit' ? moved(proposal.changes, ground) : namesakes(proposal.changes, ground.graph, years)),
    ...impossible(proposal, ground),
    ...dates.flatMap((date) => strange(date, today)),
    ...(proposal.kind === 'edit' ? proposal.changes.events.flatMap((one) => againstSources(one, ground)) : []),
  ]
  const order = ['stop', 'look', 'good']
  return found.sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone))
}
