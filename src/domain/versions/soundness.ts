import type { Card, Cards, Fact } from './cards.ts'
import { once } from './pairs.ts'
import { spanOf, year, type Span } from './when.ts'

/** Something that cannot be, or needs a second look. */
export interface Flaw {
  code: string
  who: string[]
  say: string
}
type Tell = (code: string, who: string[], say: string) => void
const spanIn = (card: Card | undefined, kind: string) => spanOf(card?.facts.find((fact) => fact.kind === kind)?.is.date)
const bornOf = (card: Card | undefined) => spanIn(card, 'BIRT') ?? spanIn(card, 'CHR')
const diedOf = (card: Card | undefined) => spanIn(card, 'DEAT') ?? spanIn(card, 'BURI')
/** Only what is so whatever the unsure dates mean. */
const surelyBefore = (one?: Span, other?: Span) => !!one && !!other && one.to < other.from
const oldest = (born?: Span, at?: Span) => (born && at ? (at.to - born.from) / year : Infinity)
const youngest = (born?: Span, at?: Span) => (born && at ? (at.from - born.to) / year : -Infinity)
const whole = (value: number) => String(Math.floor(value))

function onePerson(card: Card, tell: Tell) {
  const [born, died] = [bornOf(card), diedOf(card)]
  repeated(card, tell)
  if (surelyBefore(died, born)) tell('died-before-birth', [card.id], `${card.name}: смерть раніше за народження`)
  else if (youngest(born, died) > 105) tell('too-long', [card.id], `${card.name}: прожито ${whole(youngest(born, died))} років`)
  if (surelyBefore(spanIn(card, 'BURI'), spanIn(card, 'DEAT'))) tell('buried-before-death', [card.id], `${card.name}: похорон раніше за смерть`)
  for (const fact of card.facts) inLife(card, fact, tell)
}
function repeated(card: Card, tell: Tell) {
  const kinds = card.facts.map(({ kind }) => kind)
  for (const kind of new Set(kinds)) {
    if (once.has(kind) && kinds.indexOf(kind) !== kinds.lastIndexOf(kind)) tell('two-of-one', [card.id], `${card.name}: ${kind} записано двічі`)
  }
}
function inLife(card: Card, fact: Fact, tell: Tell) {
    if (['BIRT', 'DEAT', 'BURI'].includes(fact.kind)) return
    const at = spanOf(fact.is.date)
    const what = `${card.name}: ${nameOf(fact)}, ${fact.is.date ?? ''}`
    if (surelyBefore(at, spanIn(card, 'BIRT'))) tell('before-birth', [card.id], `${what}, раніше за народження`)
    if (surelyBefore(diedOf(card), at)) tell('after-death', [card.id], `${what}, пізніше за смерть`)
}
const nameOf = ({ kind, is }: Fact) => [kind, is.title ?? is.value].filter(Boolean).join(' ')

interface Home {
  family: Card
  parents: { role: string; card: Card }[]
  children: Card[]
}
function homeOf(family: Card, cards: Cards): Home {
  const members = family.kin.flatMap((link) => {
    const [role = '', id = ''] = link.split(' ')
    const card = cards.get(id)
    return card ? [{ role, card }] : []
  })
  return {
    family,
    parents: members.filter(({ role }) => role !== 'child'),
    children: members.filter(({ role }) => role === 'child').map(({ card }) => card),
  }
}
function parentsOf({ parents, children }: Home, tell: Tell) {
  for (const { role, card } of parents) {
    for (const child of children) {
      const [born, at] = [bornOf(card), bornOf(child)]
      const both = [card.id, child.id]
      if (oldest(born, at) < 13) tell('young-parent', both, `${card.name} має щонайбільше ${whole(oldest(born, at))} років, коли народжується ${child.name}`)
      const limit = role === 'wife' ? 52 : 80
      if (youngest(born, at) > limit) tell('old-parent', both, `${card.name} має щонайменше ${whole(youngest(born, at))} років, коли народжується ${child.name}`)
      const died = diedOf(card)
      const late = role === 'wife' ? 0 : year
      if (died && at && died.to + late < at.from) tell('born-after', both, `${child.name} народжується після смерті: ${card.name}`)
    }
  }
}
function marriage({ family, parents }: Home, tell: Tell) {
  const at = spanIn(family, 'MARR')
  for (const { card } of parents) {
    if (oldest(bornOf(card), at) < 14) tell('young-marriage', [family.id, card.id], `${card.name}: шлюб щонайбільше у ${whole(oldest(bornOf(card), at))} років`)
    if (surelyBefore(diedOf(card), at)) tell('marriage-after-death', [family.id, card.id], `${card.name}: шлюб після смерті`)
  }
}
function brothers({ children }: Home, tell: Tell) {
  const known = children.flatMap((card) => {
    const at = spanIn(card, 'BIRT')
    return at?.exact ? [{ card, at: at.from }] : []
  }).sort((a, b) => a.at - b.at)
  for (const [index, { card, at }] of known.entries()) {
    const next = known[index + 1]
    if (next && next.at - at > 2 && next.at - at < 7 * 31) tell('close-births', [card.id, next.card.id], `${card.name} і ${next.card.name}: між народженнями менш як сім місяців`)
  }
}
function reached(start: string, above: Map<string, string[]>) {
  const seen = new Set<string>()
  const line = [...(above.get(start) ?? [])]
  for (let id = line.pop(); id !== undefined; id = line.pop()) {
    if (seen.has(id)) continue
    seen.add(id)
    line.push(...(above.get(id) ?? []))
  }
  return seen
}
/** Nobody can be their own ancestor. */
function circles(cards: Cards, homes: Home[], tell: Tell) {
  const above = new Map<string, string[]>()
  for (const { parents, children } of homes) {
    for (const { id } of children) above.set(id, [...(above.get(id) ?? []), ...parents.map(({ card }) => card.id)])
  }
  for (const start of above.keys()) {
    if (reached(start, above).has(start)) tell('circle', [start], `${cards.get(start)?.name ?? start}: предок самого себе`)
  }
}
function coeval(one: Card, other: Card) {
  const [a, b] = [bornOf(one), bornOf(other)]
  // “Before” and “after” alone say too little to take two people for one.
  if (!a || !b || ![a.from, a.to, b.from, b.to].every(Number.isFinite)) return false
  return a.from - b.to <= year && b.from - a.to <= year
}
function doubles(people: Card[], tell: Tell) {
  const byName = new Map<string, Card[]>()
  for (const card of people) byName.set(card.name, [...(byName.get(card.name) ?? []), card])
  for (const group of byName.values()) {
    for (const [index, one] of group.entries()) {
      for (const other of group.slice(index + 1).filter((card) => coeval(one, card))) {
        tell('double', [one.id, other.id], `${one.name}: двоє з однаковим ім’ям народилися майже одночасно`)
      }
    }
  }
}
function broken(cards: Cards, tell: Tell) {
  for (const card of cards.values()) {
    for (const link of card.kin) if (!cards.has(link.split(' ')[1] ?? '')) tell('lost-kin', [card.id], `${card.id}: веде до неіснуючої людини ${link}`)
    for (const { is } of [...card.sources, ...card.facts.flatMap((fact) => fact.sources)]) {
      if (is.of && !cards.has(is.of)) tell('lost-source', [card.id], `${card.name}: веде до неіснуючого джерела ${is.of}`)
    }
  }
}

export function flawsIn(cards: Cards): Flaw[] {
  const flaws: Flaw[] = []
  const tell: Tell = (code, who, say) => void flaws.push({ code, who, say })
  const people = [...cards.values()].filter(({ sort }) => sort === 'person')
  const homes = [...cards.values()].filter(({ sort }) => sort === 'family').map((family) => homeOf(family, cards))
  const placed = new Set(homes.flatMap(({ family }) => family.kin.map((link) => link.split(' ')[1])))
  for (const card of people) {
    onePerson(card, tell)
    if (!placed.has(card.id)) tell('alone', [card.id], `${card.name}: без жодної родини`)
  }
  for (const home of homes) for (const check of [parentsOf, marriage, brothers]) check(home, tell)
  circles(cards, homes, tell)
  doubles(people, tell)
  broken(cards, tell)
  return flaws
}

/** What only the newer version gets wrong. */
export function newFlaws(was: Cards, now: Cards) {
  const known = flawsIn(was).map(({ code, who }) => code + who.join())
  return flawsIn(now).filter(({ code, who }) => {
    const at = known.indexOf(code + who.join())
    // Each old one excuses one, so a second of the same kind is still told.
    if (at >= 0) known.splice(at, 1)
    return at < 0
  })
}

/** Those who may still be alive, by the rule the archive itself keeps. */
export function livingIn(cards: Cards, now: number): Set<string> {
  const below = new Map<string, string[]>()
  const wed = new Map<string, string[]>()
  for (const { id, sort, kin } of cards.values()) {
    if (sort !== 'family') continue
    const members = kin.map((link) => link.split(' '))
    for (const [role, who] of members) {
      if (!who || role === 'child') continue
      wed.set(who, [...(wed.get(who) ?? []), id])
      below.set(who, [...(below.get(who) ?? []), ...members.flatMap(([part, child]) => (part === 'child' && child ? [child] : []))])
    }
  }
  const old = (id: string, limit: number) => cards.get(id)?.facts.some(({ is }) => Number(/\d{4}/.exec(is.date ?? '')?.[0] ?? Infinity) <= limit) ?? false
  const passed = (start: string) => {
    if (diedOf(cards.get(start)) ?? cards.get(start)?.facts.some(({ kind }) => kind === 'DEAT' || kind === 'BURI')) return true
    let line = [start]
    for (let depth = 0; depth <= 8 && line.length; depth++) {
      const limit = now - 110 + 15 * depth
      if (line.some((id) => old(id, limit) || (wed.get(id) ?? []).some((family) => old(family, limit + 15)))) return true
      line = [...new Set(line.flatMap((id) => below.get(id) ?? []))]
    }
    return false
  }
  return new Set([...cards.values()].filter(({ id, sort }) => sort === 'person' && !passed(id)).map(({ id }) => id))
}
