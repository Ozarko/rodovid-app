import type { Happening } from './chapters'
import { dateInWords, dayOf } from './dates.ts'
import type { Graph, Node } from './graph'
import { placeOf } from './houses.ts'
import { yearOf } from './life.ts'

/** What happens to one of the family happens to all the closest. The record stays one, with the person it is about. */
type Tie = 'child' | 'sibling' | 'parent' | 'partner'
/** An event of a relative, as the archive keeps it. */
export interface Theirs extends Pick<Happening, 'id' | 'kind' | 'date_text' | 'place' | 'family_id'> {
  person_id: string | null
  church?: boolean
}
export interface Shared {
  key: string
  /** The relative it is told of. Their own page holds the record and its proofs. */
  id: string
  name: string
  words: string
  year: string | undefined
  date: string | undefined
  place: string | null
  order: number
}
export function siblings(graph: Graph, { id, parents }: Node) {
  const born = [...parents].flatMap((parent) => [...(graph.get(parent)?.children ?? [])])
  return new Set(born.filter((other) => other !== id))
}
function circle(graph: Graph, person: Node) {
  const ties: [Tie, Set<string>][] = [
    ['child', person.children],
    ['sibling', siblings(graph, person)],
    ['parent', person.parents],
    ['partner', person.partners],
  ]
  return ties.flatMap(([tie, ids]) => [...ids].flatMap((id) => ({ tie, one: graph.get(id) }))).flatMap(({ tie, one }) => (one ? [{ tie, one }] : []))
}
const weds = (tie: Tie) => tie === 'child' || tie === 'sibling'
/** Whose events to ask for: the closest people, and the families their children, brothers and sisters founded. */
export function closest(graph: Graph, person: Node) {
  const near = circle(graph, person)
  return {
    people: [...new Set(near.map(({ one }) => one.id))].sort(),
    families: [...new Set(near.flatMap(({ tie, one }) => (weds(tie) ? [...one.founded.keys()] : [])))].sort(),
  }
}

/** He, she, and when nobody wrote it down. */
const who: Record<Tie, [string, string, string]> = {
  child: ['син', 'донька', 'дитина'],
  sibling: ['брат', 'сестра', ''],
  parent: ['батько', 'мати', ''],
  partner: ['чоловік', 'дружина', ''],
}
const what: Record<string, [string, string, string]> = {
  BIRT: ['Народився', 'Народилася', 'Народження в родині'],
  MARR: ['Одружився', 'Одружилася', 'Весілля в родині'],
  church: ['Повінчався', 'Повінчалася', 'Вінчання в родині'],
  DEAT: ['Помер', 'Померла', 'Смерть у родині'],
}
function inWords(kind: string, tie: Tie, one: Node) {
  const place = placeOf(one)
  // "Дитина" is a she in the language, whoever the child is.
  if (!place && who[tie][2]) return `${what[kind]?.[1] ?? ''} ${who[tie][2]}`
  const form = place === 'husband' ? 0 : place === 'wife' ? 1 : 2
  return `${what[kind]?.[form] ?? ''} ${who[tie][form]}`.trim()
}
const told: Record<Tie, string[]> = {
  child: ['BIRT', 'MARR', 'DEAT'],
  sibling: ['BIRT', 'MARR', 'DEAT'],
  parent: ['DEAT'],
  partner: ['DEAT'],
}

const yearIn = (day: number) => Math.floor(day / 10_000)
const exact = (day: number) => day % 10_000 > 0
const before = (a: number, b: number) => yearIn(a) < yearIn(b) || (exact(a) && exact(b) && a < b)
interface Span {
  born: number | undefined
  /** The last day that is surely within the life. Nothing, if the person is alive. */
  end: number | undefined
}
/** A life from its birth to its end. When the end is not recorded, only the last thing known of it is sure. */
function spanOf(own: Pick<Happening, 'kind' | 'date_text'>[], births: number[], passed: boolean): Span {
  const at = (...kinds: string[]) => own.filter(({ kind }) => kinds.includes(kind)).flatMap(({ date_text }) => dayOf(date_text) ?? [])
  const [born] = at('BIRT')
  const [died] = [...at('DEAT'), ...at('BURI')]
  if (died ?? !passed) return { born, end: died }
  return { born, end: Math.max(0, ...own.flatMap(({ date_text }) => dayOf(date_text) ?? []), ...births) }
}
/** A child of one's own is always an event of one's life. The rest counts only while the person surely lived. */
const lived = ({ born, end }: Span, day: number) => born !== undefined && !before(day, born) && !(end !== undefined && before(end, day))

interface Life {
  graph: Graph
  person: Node
  own: Pick<Happening, 'kind' | 'date_text'>[]
  theirs: Theirs[]
  passed: boolean
}
export function sharedIn({ graph, person, own, theirs, passed }: Life): Shared[] {
  const found = circle(graph, person).flatMap(({ tie, one }) =>
    theirs
      .filter(({ kind, person_id, family_id }) =>
        told[tie].includes(kind) && (kind === 'MARR' ? !!family_id && one.founded.has(family_id) : person_id === one.id),
      )
      .flatMap((event) => {
        const day = dayOf(event.date_text)
        return day === undefined ? [] : [{ tie, one, event, day, birth: tie === 'child' && event.kind === 'BIRT' }]
      }),
  )
  const span = spanOf(own, found.filter(({ birth }) => birth).map(({ day }) => day), passed)
  return found
    .filter(({ birth, day }) => birth || lived(span, day))
    .map(({ tie, one, event, day }) => {
      const words = dateInWords(event.date_text)
      return {
        ...{ key: `${event.id} ${one.id}`, id: one.id, name: one.display_name, words: inWords(event.church ? 'church' : event.kind, tie, one) },
        ...{ year: yearOf(event.date_text), place: event.place },
        // A bare year is already said beside it.
        date: words && /\p{L}{3,}.*\s\d{3,4}/u.test(words) && !/^близько \d/.test(words) ? words : undefined,
        // Within the same year nothing comes before one's own birth.
        order: Math.max(day, (span.born ?? 0) + 0.25),
      }
    })
    .sort((a, b) => a.order - b.order)
}
