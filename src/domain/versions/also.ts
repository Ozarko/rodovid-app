import type { GedcomNode, GedcomRecord } from '../gedcom/parser.ts'
import { clean, type Cards } from './cards.ts'

const shown = new Set(['SEX', 'NOTE', 'SOUR', 'FAMS', 'HUSB', 'WIFE', 'CHIL', 'OBJE', 'TITL', 'AUTH', 'PUBL', 'CHAN'])
const lineOf = ({ tag, value, children }: GedcomNode): string => [tag, value, ...children.map(lineOf)].filter(Boolean).join(' ')

/** What a record says in lines that no column holds, such as a married name, so that not one line is passed over. */
export function withRest(cards: Cards, records: readonly GedcomRecord[]): Cards {
  for (const { root: { xref, children } } of records) {
    const card = xref ? cards.get(xref) : undefined
    if (!card) continue
    const facts = new Set(card.facts.map(({ kind }) => kind))
    const left = children.filter(({ tag }) => !shown.has(tag) && !facts.has(tag))
    // The name itself has its column. What stands under it has none.
    const name = left.find(({ tag }) => tag === 'NAME')
    const lines = left.flatMap((node) => (node === name ? node.children : [node])).map(lineOf)
    card.is.also = clean(lines.join('; '))
  }
  return cards
}
