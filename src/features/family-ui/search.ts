import type { Node } from './graph'

/** Words as they sound, whatever apostrophe or letter they were written with. */
export const plain = (text: string) => text.toLowerCase().replace(/[’'ʼ`]/g, '').replace(/ґ/g, 'г')
/** Words in any order: some people write the surname first, and some last. A whole word counts more than its beginning. */
export function found<T extends Pick<Node, 'display_name'>>(people: T[], term: string) {
  const words = plain(term).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const weight = (name: string) => {
    const parts = plain(name).split(/[\s-]+/)
    const best = (word: string) => Math.max(...parts.map((part) => (part === word ? 2 : part.startsWith(word) ? 1 : 0)))
    return words.reduce((sum, word) => sum + best(word), 0)
  }
  return people
    .filter(({ display_name }) => words.every((word) => plain(display_name).includes(word)))
    .map((one) => [weight(one.display_name), one] as const)
    .sort(([a, one], [b, other]) => b - a || one.display_name.localeCompare(other.display_name, 'uk'))
    .map(([, one]) => one)
}
