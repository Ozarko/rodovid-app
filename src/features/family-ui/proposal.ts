import { z } from 'zod'
import { kinds } from './chapters.ts'
import { contactWords, isContactKind } from './contact.ts'
import { yearsAt } from './homes.ts'
import { dateInWords } from './dates.ts'
import { paperInWords } from './papers.ts'

const text = z.string().nullish()
const change = z.object({ was: text, to: text })
const fact = z.object({ title: text, date_text: text, place: text, notes: text, region: text })
const home = z.object({ address: text, from_date: text, to_date: text })
/** A person of the tree by id, or only a name. */
const tag = z.object({ id: text, name: text, x: z.number().nullish(), y: z.number().nullish() })
const ids = z.array(z.string())
const photoKind = z.enum(['photo', 'document'])
const evidence = z.string().default('')
/** A paper that proves the change: its scan, its address on a site, or both. It joins the archive together with it. */
const document = z.object({ path: text, url: text, description: z.string(), /** Only for the living. */ paper: text }).optional()
/** A decided proposal keeps the kind of a contact without its value. */
const reach = z.object({ kind: z.string(), value: text })
const shapes = {
  edit: z.object({
    ...{ evidence, document },
    person: z.object({ display_name: change.optional(), notes: change.optional() }).optional(),
    events: z
      .array(
        z.object({
          ...{ id: text, family_id: text, kind: z.string(), was: fact.optional(), to: fact.optional() },
          remove: z.literal(true).optional(),
          /** Only a new event brings a picture of itself. */
          picture: z.object({ path: z.string(), description: z.string() }).optional(),
        }),
      )
      .default([]),
    addresses: z
      .array(z.object({ id: text, was: home.optional(), to: home.optional(), remove: z.literal(true).optional() }))
      .default([]),
  }),
  relative: z.object({
    ...{ evidence, document, name: z.string(), sex: text, family_id: text },
    /** The other parent of a child, when the two have no family yet. */
    partner_id: text,
    link: z.enum(['father', 'mother', 'spouse', 'child', 'sibling']),
    events: z.array(z.object({ kind: z.string(), date_text: text, place: text })).default([]),
  }),
  photo: z.object({
    ...{ evidence, id: z.string() },
    /** Only a new picture brings its file. */
    path: text,
    was: z
      .object({
        ...{ revision: z.number(), kind: photoKind, description: text, date_text: text },
        ...{ events: ids, people: ids, names: ids },
      })
      .nullish(),
    to: z
      .object({
        ...{ kind: photoKind, description: z.string(), date_text: text, paper: text },
        ...{ events: ids, people: z.array(tag) },
      })
      .optional(),
    remove: z.literal(true).optional(),
  }),
  portrait: z.object({ was: text, path: text }),
  removal: z.object({ evidence }),
  contact: z.object({ id: text, was: reach.optional(), to: reach.optional(), remove: z.literal(true).optional() }),
}
type Shapes = typeof shapes
export type Kind = keyof Shapes
export type Changes<K extends Kind> = z.input<Shapes[K]>
export type Link = Changes<'relative'>['link']
export type Proposal =
  | { [K in Kind]: { kind: K; changes: z.output<Shapes[K]> } }[Kind]
  /** Something this version of the application cannot read. */
  | { kind: 'words'; changes: { evidence: string } }

const known = (kind: string): kind is Kind => Object.hasOwn(shapes, kind)
export function proposalOf(kind: string, value: unknown): Proposal {
  if (known(kind)) {
    const { success, data } = shapes[kind].safeParse(value)
    if (success) return { kind, changes: data } as Proposal
  }
  const note = z.object({ note: z.string() }).safeParse(value)
  return { kind: 'words', changes: { evidence: note.data?.note ?? 'Цю пропозицію не вдалося прочитати.' } }
}
/** What the author told. When it is only the name of the document, the document stands beside it anyway. */
export function evidenceOf({ changes }: Proposal) {
  if (!('evidence' in changes)) return ''
  return 'document' in changes && changes.document?.description === changes.evidence ? '' : changes.evidence
}

/** Files that exist only because of this proposal. Nobody needs them once it is refused. */
export function uploadsOf({ kind, changes }: Proposal) {
  if (kind === 'edit' || kind === 'relative') {
    const pictures = kind === 'edit' ? changes.events.flatMap(({ picture }) => picture?.path ?? []) : []
    return [...pictures, ...(changes.document?.path ? [changes.document.path] : [])]
  }
  return (kind === 'portrait' || kind === 'photo') && changes.path ? [changes.path] : []
}
/** Pictures that help to judge a proposal: new files, and those of the archive by their ids. */
export function picturesOf(proposal: Proposal, pathOf: (id: string) => string | undefined) {
  const { kind, changes } = proposal
  const known = kind === 'photo' && !changes.path ? pathOf(changes.id) : undefined
  return known ? [known] : uploadsOf(proposal)
}
export const inWords = (date: string | null | undefined) => dateInWords(date ?? null) ?? date ?? ''

/** For a man, for a woman, and when nobody said. */
const links: Record<Link, readonly [string, string, string]> = {
  father: ['Батько', 'Батько', 'Батько'],
  mother: ['Мати', 'Мати', 'Мати'],
  spouse: ['Чоловік', 'Дружина', 'Чоловік або дружина'],
  child: ['Син', 'Донька', 'Дитина'],
  sibling: ['Брат', 'Сестра', 'Брат або сестра'],
}
export const linkInWords = (link: Link, sex?: string | null) => links[link][sex === 'M' ? 0 : sex === 'F' ? 1 : 2]

export interface Row {
  what: string
  was: string
  to: string
}
/** Names of the people and the events a proposal speaks of. */
export interface Names {
  person: (id: string) => string
  event: (id: string) => string
  /** The parents of a family. */
  family: (id: string) => string
}
const fields = [
  ['title', 'назва'],
  ['date_text', 'дата'],
  ['place', 'місце'],
  ['notes', 'нотатка'],
  ['region', 'історія краю'],
] as const
type Fact = z.infer<typeof fact>
const say = (key: keyof Fact, value?: string | null) => (key === 'date_text' ? inWords(value) : (value ?? ''))
const factInWords = (one?: Fact) =>
  fields
    .map(([key]) => say(key, one?.[key]))
    .filter(Boolean)
    .join(', ')

const homeInWords = (one?: z.infer<typeof home>) =>
  [one?.address, yearsAt(one?.from_date, one?.to_date)].filter(Boolean).join(', ')

/** A new event is told like in its form: what happened, when, where and the rest. */
const asked = { date_text: 'Коли', place: 'Де', notes: 'Подробиці', region: 'Історія краю' } as const
const newcomer = (name: string, to?: Fact): Row[] => [
  { what: 'Нова подія', was: '', to: name },
  ...(Object.keys(asked) as (keyof typeof asked)[]).flatMap((key) => {
    const said = say(key, to?.[key])
    return said ? { what: asked[key], was: '', to: said } : []
  }),
]
function editRows({ person, events, addresses }: z.output<Shapes['edit']>): Row[] {
  const named = [
    { what: 'Ім’я', pair: person?.display_name },
    { what: 'Про людину', pair: person?.notes },
  ]
  return [
    ...named.flatMap(({ what, pair }) => (pair ? { what, was: pair.was ?? '', to: pair.to ?? '' } : [])),
    ...events.flatMap(({ id, kind, was, to, remove, picture }) => {
      const name = was?.title ?? to?.title ?? kinds[kind] ?? kind
      if (remove) return { what: `${name}, видалити подію`, was: factInWords(was), to: '' }
      if (!id) return [...newcomer(name, to), ...(picture ? [{ what: 'Світлина', was: '', to: picture.description }] : [])]
      return fields.flatMap(([key, field]) => {
        const row = { what: `${name}, ${field}`, was: say(key, was?.[key]), to: say(key, to?.[key]) }
        return row.was === row.to ? [] : row
      })
    }),
    ...addresses.map(({ id, was, to, remove }) => ({
      what: remove ? 'Адреса, видалити' : id ? 'Адреса' : 'Адреса (нова)',
      ...{ was: homeInWords(was), to: homeInWords(to) },
    })),
  ]
}
function relativeRows(changes: z.output<Shapes['relative']>, { family, person }: Names): Row[] {
  const { link, sex, name, events, family_id, partner_id } = changes
  return [
    { what: `Нова людина, ${linkInWords(link, sex).toLowerCase()}`, was: '', to: name },
    ...(family_id ? [{ what: 'Сім’я', was: '', to: family(family_id) }] : []),
    ...(partner_id ? [{ what: 'Другий з батьків', was: '', to: person(partner_id) }] : []),
    ...events.flatMap(({ kind, date_text, place }) => {
      const to = [inWords(date_text), place].filter(Boolean).join(', ')
      return to ? { what: kinds[kind] ?? kind, was: '', to } : []
    }),
  ]
}
const photoWord = (kind: 'photo' | 'document') => ({ photo: 'світлина', document: 'документ' })[kind]
type Snap = z.output<Shapes['photo']>
/** Both sides of a photograph in the same words, so that they can be compared. */
function photoInWords(photo: Snap['was'] | Snap['to'], { person, event }: Names) {
  const list = (all: string[]) => all.sort().join(', ')
  if (!photo) return { опис: '', коли: '', події: '', люди: '', 'люди не з дерева': '', це: '' }
  const ids = photo.people.flatMap((one) => (typeof one === 'string' ? one : (one.id ?? [])))
  const strangers = 'names' in photo ? photo.names : photo.people.flatMap((one) => (typeof one === 'string' ? [] : (one.name ?? [])))
  return {
    ...{ опис: photo.description ?? '', коли: inWords(photo.date_text), події: list(photo.events.map(event)) },
    ...{ люди: list(ids.map(person)), 'люди не з дерева': list([...strangers]), це: photoWord(photo.kind) },
  }
}
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
function photoRows({ was, to, remove }: Snap, names: Names): Row[] {
  const name = capital(photoWord(to?.kind ?? was?.kind ?? 'photo'))
  if (remove) return [{ what: `${name}, видалити`, was: 'є в архіві', to: '' }]
  const [before, after] = [photoInWords(was, names), photoInWords(to, names)]
  return (Object.keys(after) as (keyof typeof after)[])
    // A new picture has already been named by its kind.
    .filter((key) => before[key] !== after[key] && (was ?? key !== 'це'))
    .map((key) => ({ what: `${name}, ${key}`, was: before[key], to: after[key] }))
}
/** Whoever decides is told that this is a document of someone alive, and which one its author calls it. */
const livingRows = (paper: string | null | undefined): Row[] =>
  paper ? [{ what: 'Документ живої людини', was: '', to: paperInWords(paper) }] : []
const paperRows = ({ document: paper }: Pick<z.output<Shapes['relative']>, 'document'>): Row[] =>
  paper
    ? [...livingRows(paper.paper), { what: 'Документ', was: '', to: [paper.description, paper.url].filter(Boolean).join('. ') }]
    : []
function contactRows({ id, was, to, remove }: z.output<Shapes['contact']>): Row[] {
  const say = (one: typeof was) => {
    if (!one) return ''
    const word = isContactKind(one.kind) ? contactWords[one.kind] : one.kind
    return `${word}: ${one.value ?? 'в історії не зберігається'}`
  }
  return [{ what: remove ? 'Контакт, прибрати' : id ? 'Контакт' : 'Контакт (новий)', was: say(was), to: say(to) }]
}
/** A proposal field by field, in words. */
export function rowsOf({ kind, changes }: Proposal, names: Names): Row[] {
  switch (kind) {
    case 'edit':
      return [...editRows(changes), ...paperRows(changes)]
    case 'relative':
      return [...relativeRows(changes, names), ...paperRows(changes)]
    case 'photo':
      return [...livingRows(changes.to?.paper), ...photoRows(changes, names)]
    case 'portrait':
      return [{ what: 'Портрет', was: '', to: changes.path ? 'новий' : 'без вибраного портрета' }]
    case 'removal':
      return [{ what: 'Видалити людину з дерева', was: '', to: 'так' }]
    case 'contact':
      return contactRows(changes)
    case 'words':
      return []
  }
}
