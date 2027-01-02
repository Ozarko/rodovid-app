import type { Graph, Node } from './graph'

/** Words as they sound, whatever apostrophe or letter they were written with. */
export const plain = (text: string) => text.toLowerCase().replace(/[’'ʼ`]/g, '').replace(/ґ/g, 'г')
const surname = (name: string) => name.trim().split(/\s+/).slice(1).at(-1)
/** The same surname as a woman bears it. Most surnames do not change. */
const hers = (name: string) => name.replace(/ий$/, 'а').replace(/([еєо]в|[eo]v)$/, (end) => end + (end.endsWith('v') ? 'a' : 'а'))
/** Surnames of the husbands. A tree keeps a woman under the one she was born with, but her family knows her by this one. */
function husbands(graph: Graph, one: Node) {
  const own = surname(one.display_name)
  const names = [...one.founded].flatMap(([family, role]) =>
    role === 'wife'
      ? [...one.partners].flatMap((id) => {
          const other = graph.get(id)
          const name = other?.founded.get(family) === 'husband' && surname(other.display_name)
          return name ? [name] : []
        })
      : [],
  )
  return [...new Set(names)].filter((name) => own !== name && own !== hers(name))
}
/** A name as a list of found people tells it: a woman is known by both her surnames. */
export function called(graph: Graph, one: Node) {
  const names = husbands(graph, one).map(hers)
  return names.length ? `${one.display_name}, у шлюбі ${names.join(', ')}` : one.display_name
}
/** Words in any order: some people write the surname first, and some last. A whole word counts more than its beginning. */
export function found(graph: Graph, people: Node[], term: string) {
  const words = plain(term).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const weight = (name: string) => {
    const parts = plain(name).split(/[\s-]+/)
    const best = (word: string) => Math.max(...parts.map((part) => (part === word ? 2 : part.startsWith(word) ? 1 : 0)))
    return words.reduce((sum, word) => sum + best(word), 0)
  }
  const holds = (name: string) => words.every((word) => plain(name).includes(word))
  return people
    .flatMap((one) => {
      const name = one.display_name
      if (holds(name)) return [{ one, own: true, weight: weight(name) }]
      const both = [name, ...husbands(graph, one).flatMap((his) => [his, hers(his)])].join(' ')
      return holds(both) ? [{ one, own: false, weight: weight(both) }] : []
    })
    .sort(
      (a, b) =>
        Number(b.own) - Number(a.own) ||
        b.weight - a.weight ||
        a.one.display_name.localeCompare(b.one.display_name, 'uk'),
    )
    .map(({ one }) => one)
}
