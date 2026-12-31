import type { Graph, Node } from './graph'

/** One family as a person sees it: who founded it and who was born into it. */
export interface House {
  id: string
  husband: Node | undefined
  wife: Node | undefined
  children: Node[]
}
function houseOf(graph: Graph, near: Iterable<string>, id: string): House {
  const people = [...near].flatMap((one) => graph.get(one) ?? []).filter(({ families }) => families.has(id))
  const at = (place: string) => people.find(({ founded }) => founded.get(id) === place)
  return {
    id,
    husband: at('husband'),
    wife: at('wife'),
    children: people.filter(({ founded }) => !founded.has(id)),
  }
}
/** Families the person founded, and the ones they were born into. */
export function housesOf(graph: Graph, person: Node) {
  const brood = [...person.parents].flatMap((id) => [...(graph.get(id)?.children ?? [])])
  const near = new Set([person.id, ...person.parents, ...person.partners, ...person.children, ...brood])
  const all = [...person.families].map((id) => houseOf(graph, near, id))
  return {
    own: all.filter(({ id }) => person.founded.has(id)),
    born: all.filter(({ id }) => !person.founded.has(id)),
  }
}
const list = new Intl.ListFormat('uk')
const names = (people: (Node | undefined)[]) => list.format(people.flatMap((one) => one?.display_name ?? []))

export interface Tie {
  label: string
  link: 'father' | 'mother' | 'spouse' | 'child' | 'sibling'
  sex: 'M' | 'F'
  /** Families the new person may join. An undefined id means a new family. */
  into: { id: string | undefined; label: string }[]
}
type Place = 'husband' | 'wife'
const across = { husband: 'wife', wife: 'husband' } as const

/** Families where a partner may stand. A family has one place of each kind, so a wife is not offered a wife. */
function marriages(own: House[], person: Node, at: Place) {
  const places = [...person.founded.values()]
  if (places.length && !places.includes(across[at])) return []
  const alone = own.filter((house) => !house[at] && person.founded.get(house.id) === across[at])
  return [
    ...alone.map(({ id, children }) => ({
      id,
      label: `Спільні діти: ${names(children) || 'ще не записані'}`,
    })),
    { id: undefined, label: 'Без спільних дітей у дереві' },
  ]
}
/** The place of a person in a family: by the sex, or by the families they founded when nobody wrote it down. */
export function placeOf({ sex, founded }: Node): Place | undefined {
  if (sex === 'M') return 'husband'
  if (sex === 'F') return 'wife'
  const places = new Set(founded.values())
  return places.size === 1 ? [...places][0] : undefined
}
/** Who may be the other parent of a child. Someone without a known place may be anyone. */
export function otherParents(graph: Graph, person: Node) {
  const at = across[placeOf(person) ?? 'husband']
  return [...graph.values()].filter(
    (one) =>
      one !== person &&
      (placeOf(one) ?? at) === at &&
      !person.parents.has(one.id) &&
      !person.children.has(one.id),
  )
}
/** The only partner is the likely other parent. Of several nobody is chosen in advance. */
export function likelyParent(graph: Graph, person: Node) {
  const [one, more] = otherParents(graph, person).filter(({ id }) => person.partners.has(id))
  return more ? undefined : one
}
/** The family a child of these two joins. Without a common one the archive makes a new family. */
export function birthOf(person: Node, other: Node | undefined, graph: Graph) {
  const { own } = housesOf(graph, person)
  if (other) {
    const shared = own.find(({ id }) => other.founded.has(id))
    return shared ? { family_id: shared.id } : { partner_id: other.id }
  }
  // Children whose other parent is unknown already stand in one family. Of several nobody can tell which.
  const [one, more] = own.filter(({ husband, wife }) => !husband || !wife)
  return { family_id: more ? undefined : one?.id }
}
/** Everyone who can still be added next to a person. A father who is known is not offered again. */
export function tiesOf(graph: Graph, person: Node): Tie[] {
  const { own, born } = housesOf(graph, person)
  const parents = (house: House) => names([house.husband, house.wife]) || 'Батьки ще не записані'
  const place = (at: Place) =>
    born.length
      ? born
          .filter((house) => !house[at])
          .map((house) => ({
            id: house.id,
            label: names([house[across[at]]]) || 'Ще не записано',
          }))
      : [{ id: undefined, label: 'Ще не записано' }]
  // The form asks for both parents of a child by name, and `birthOf` finds their family.
  const child = [{ id: undefined, label: person.display_name }]
  const sibling = born.map((house) => ({
    id: house.id,
    label: parents(house),
  }))
  const all: Tie[] = [
    { label: 'Батько', link: 'father', sex: 'M', into: place('husband') },
    { label: 'Мати', link: 'mother', sex: 'F', into: place('wife') },
    {
      label: 'Чоловік',
      link: 'spouse',
      sex: 'M',
      into: marriages(own, person, 'husband'),
    },
    {
      label: 'Дружина',
      link: 'spouse',
      sex: 'F',
      into: marriages(own, person, 'wife'),
    },
    { label: 'Син', link: 'child', sex: 'M', into: child },
    { label: 'Донька', link: 'child', sex: 'F', into: child },
    { label: 'Брат', link: 'sibling', sex: 'M', into: sibling },
    { label: 'Сестра', link: 'sibling', sex: 'F', into: sibling },
  ]
  return all.filter(({ into }) => into.length > 0)
}
const words = (name: string) =>
  name
    .toLowerCase()
    .replace(/['ʼ`]/g, '’')
    .split(/[^\p{L}’]+/u)
    .filter(Boolean)
/** Two words at least, or half the village is alike. */
const holds = (all: string[], some: string[]) => some.length > 1 && some.every((word) => all.includes(word))

/** People whose names hold every word that was typed, and those whose whole name was typed with more words. */
export function alike(graph: Graph, name: string) {
  const said = words(name)
  return [...graph.values()]
    .filter(({ display_name }) => {
      const known = words(display_name)
      return holds(known, said) || holds(said, known)
    })
    .slice(0, 4)
}
