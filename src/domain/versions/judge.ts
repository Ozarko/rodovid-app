import type { Card, Cards, Fact, Source, Told } from './cards.ts'
import { factsAlike, once, pair, same, sourcesAlike } from './pairs.ts'
import type { Flaw } from './soundness.ts'

/**
 * take: the new version says more, or says it anew, and nothing argues with it.
 * look: it is taken as well, but somebody has to read it first, because something was replaced, dropped or cannot be.
 * site: the archive was changed by the family after the older version, so taking the new one would undo their words.
 */
export type Verdict = 'take' | 'look' | 'site'
export interface Field {
  name: string
  was: string | null
  /** What the site holds, when it is not what the older version held. */
  site?: string | null
  now: string | null
}
export interface Change {
  card: string
  name: string
  sort: Card['sort']
  verdict: Verdict
  act: 'added' | 'changed' | 'gone'
  about: string
  /** The row of the older version, which is also the row on the site. */
  row?: string | undefined
  reasons: string[]
  fields: Field[]
  sources: { added: Told[]; gone: Told[]; changed: [was: Told, now: Told][] }
  /** The whole fact of the new version. */
  fact?: Told | undefined
}
export interface Versions {
  was: Cards
  site: Cards
  now: Cards
  flaws: readonly Flaw[]
}
type Sources = Change['sources']
const nothing = (): Sources => ({ added: [], gone: [], changed: [] })

/** Everything the older text said is still there. */
export function kept(was: string, now: string) {
  const parts = was.split(/(?<=[.!?;])\s+/).map((part) => part.replace(/[.;]$/, ''))
  return parts.every((part) => holds(now, part))
}
/** “House 4” is not there when only “House 47” is. */
function holds(text: string, part: string) {
  const inWord = (sign: string | undefined) => !!sign && /[\p{L}\p{N}]/u.test(sign)
  for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + 1)) {
    if (!inWord(text[at - 1]) && !inWord(text[at + part.length])) return true
    if (!part) return true
  }
  return false
}
function reasonFor({ name, was, now }: Field) {
  if (was === null) return []
  if (now === null) return [`${name}-dropped`]
  if (['note', 'page', 'also'].includes(name)) return kept(was, now) ? [] : [`${name}-rewritten`]
  return [`${name}-changed`]
}
function fieldsOf(was: Told, now: Told, site: Told | undefined): Field[] {
  const names = [...new Set([...Object.keys(was), ...Object.keys(now)])]
  return names.flatMap((name) => {
    const field: Field = { name, was: was[name] ?? null, now: now[name] ?? null }
    if (field.was === field.now) return []
    const there = site && name in site ? (site[name] ?? null) : field.was
    return there === field.was ? [field] : [{ ...field, site: there }]
  })
}
function sourcesOf(was: readonly Source[], now: readonly Source[]): Sources {
  const { both, added, gone } = pair(was, now, sourcesAlike)
  return {
    added: added.map(({ is }) => is),
    gone: gone.map(({ is }) => is),
    changed: both.flatMap(([a, b]): [Told, Told][] => (same(a.is, b.is) ? [] : [[a.is, b.is]])),
  }
}
function proofReasons({ gone, changed }: Sources) {
  const lost = changed.some(([was, now]) => fieldsOf(was, now, undefined).some((field) => reasonFor(field).length))
  return [...(gone.length ? ['source-dropped'] : []), ...(lost ? ['source-rewritten'] : [])]
}
const some = ({ added, gone, changed }: Sources) => added.length + gone.length + changed.length > 0
function weigh(fields: Field[], reasons: string[]): Verdict {
  if (fields.some(({ site, now }) => site !== undefined && site !== now)) return 'site'
  return reasons.length ? 'look' : 'take'
}

function cardChange(was: Card, now: Card, site: Card | undefined): Change[] {
  const fields = fieldsOf(was.is, now.is, site?.is)
  const kin = pair(was.kin, now.kin, (a, b) => Number(a === b))
  for (const link of kin.gone) fields.push({ name: 'kin', was: link, now: null })
  for (const link of kin.added) fields.push({ name: 'kin', was: null, now: link })
  const pictures = pair(was.pictures, now.pictures, (a, b) => Number(a === b))
  for (const picture of pictures.gone) fields.push({ name: 'picture', was: picture, now: null })
  for (const picture of pictures.added) fields.push({ name: 'picture', was: null, now: picture })
  const sources = sourcesOf(was.sources, now.sources)
  if (!fields.length && !some(sources)) return []
  const reasons = [...fields.flatMap(reasonFor), ...(kin.added.length ? ['kin-added'] : []), ...proofReasons(sources), ...ownReasons(was, site)]
  return [{ ...about(now), act: 'changed', about: 'card', reasons, fields, sources, verdict: ownReasons(was, site).length ? 'site' : weigh(fields, reasons) }]
}
/** What the family did to the links and the sources of a card after the older version. */
function ownReasons(was: Card, site: Card | undefined) {
  if (!site) return ['removed-on-site']
  const sources = some(sourcesOf(was.sources, site.sources)) ? ['sources-changed-on-site'] : []
  return was.kin.join() === site.kin.join() ? sources : [...sources, 'kin-changed-on-site']
}
const about = ({ id, name, sort }: Card) => ({ card: id, name, sort })

function changed(card: Card, [was, now]: [Fact, Fact], site: Fact | undefined): Change[] {
  const fields = fieldsOf(was.is, now.is, site?.is)
  const sources = sourcesOf(was.sources, now.sources)
  if (!fields.length && !some(sources)) return []
  const own = !site ? ['removed-on-site'] : some(sourcesOf(was.sources, site.sources)) ? ['sources-changed-on-site'] : []
  const reasons = [...fields.flatMap(reasonFor), ...proofReasons(sources), ...own]
  const verdict = own.length ? 'site' : weigh(fields, reasons)
  return [{ ...about(card), act: 'changed', about: now.kind, row: site?.id ?? was.id, reasons, fields, sources, fact: now.is, verdict }]
}
function gone(card: Card, fact: Fact): Change {
  const fields = fieldsOf(fact.is, {}, undefined)
  const sources = { ...nothing(), gone: fact.sources.map(({ is }) => is) }
  return { ...about(card), act: 'gone', about: fact.kind, row: fact.id, reasons: ['fact-dropped'], fields, sources, verdict: 'look' }
}
function added(card: Card, fact: Fact, own: Fact | undefined): Change {
  const fields = fieldsOf({}, fact.is, own?.is)
  const reasons = [
    ...(own ? ['already-on-site'] : []),
    ...(fact.sources.length || fact.is.note ? [] : ['no-proof']),
  ]
  const sources = { ...nothing(), added: fact.sources.map(({ is }) => is) }
  return { ...about(card), act: 'added', about: fact.kind, row: own?.id, reasons, fields, sources, fact: fact.is, verdict: own ? 'site' : weigh([], reasons) }
}
/** Which row of the site holds each fact of the older version: the one with its number, or else the one with its words. */
function onSite(was: Card, site: Card | undefined) {
  const numbered = new Map(site?.facts.map((fact) => [fact.id, fact]))
  const found = new Map<Fact, Fact>()
  for (const fact of was.facts) {
    const row = numbered.get(fact.id)
    if (row) found.set(fact, row)
  }
  const taken = new Set(found.values())
  const left = pair(was.facts.filter((fact) => !found.has(fact)), site?.facts.filter((fact) => !taken.has(fact)) ?? [], factsAlike)
  for (const [fact, row] of left.both) found.set(fact, row)
  return found
}
function factChanges(was: Card, now: Card, site: Card | undefined): Change[] {
  const there = onSite(was, site)
  const old = new Set(there.values())
  const pairs = pair(was.facts, now.facts, factsAlike)
  // What the family wrote themselves may be the very thing that the research has now found.
  const own = pair(site?.facts.filter((fact) => !old.has(fact)) ?? [], pairs.added, factsAlike)
  const met = new Map(own.both.map(([a, b]) => [b, a]))
  return [
    ...pairs.both.flatMap((two) => changed(now, two, there.get(two[0]))),
    ...pairs.gone.map((fact) => gone(now, fact)),
    ...pairs.added.map((fact) => added(now, fact, met.get(fact))),
  ]
}
const empty = (card: Card): Card => ({ ...card, is: {}, facts: [], sources: [], kin: [], pictures: [] })
function whole(was: Card | undefined, now: Card | undefined, site: Card | undefined): Change[] {
  if (was && now) return [...cardChange(was, now, site), ...factChanges(was, now, site)]
  if (now) {
    const none = empty(now)
    return [...cardChange(none, now, none).map((one): Change => ({ ...one, act: 'added', reasons: [], verdict: 'take' })), ...factChanges(none, now, undefined)]
  }
  if (!was) return []
  const sources = { ...nothing(), gone: was.sources.map(({ is }) => is) }
  const card: Change = { ...about(was), act: 'gone', about: 'card', reasons: ['card-dropped'], fields: fieldsOf(was.is, {}, undefined), sources, verdict: 'look' }
  return [card, ...was.facts.map((fact) => gone(was, fact))]
}

/** All that differs between two versions, next to what the site holds now. Nothing is left out. */
export function changesIn({ was, site, now, flaws }: Versions): Change[] {
  const wrong = new Map<string, string[]>()
  for (const { code, who } of flaws) for (const id of who) wrong.set(id, [...(wrong.get(id) ?? []), code])
  const ids = [...new Set([...was.keys(), ...now.keys()])]
  return ids.flatMap((id) => whole(was.get(id), now.get(id), site.get(id))).map((change) => {
    const bad = wrong.get(change.card)
    // A doubt about a person concerns what is said of their own dates and family, not every line about them.
    if (!bad || !(once.has(change.about) || change.about === 'card')) return change
    return { ...change, reasons: [...change.reasons, ...bad], verdict: change.verdict === 'take' ? 'look' : change.verdict }
  })
}
