import type { Graph, Node } from './graph'

/** What one relative told at one time. */
export interface Memory {
  /** The heading as it is written: who told it and when. */
  head: string
  lines: {
    words: string
    quoted: boolean
    /** What the one who wrote it down explains after the words. */
    aside?: string
  }[]
}
/** A note in three parts: the life told as one story, what the family remembers, and how it was found out. */
export interface Lore {
  life: string[]
  memories: Memory[]
  research: string[]
}
const parts = { життя: 'life', 'спогади родини': 'memories', дослідження: 'research' } as const
type Part = (typeof parts)[keyof typeof parts]

const bare = (line: string) => line.replace(/^#+\s*|\*\*/g, '').replace(/:\s*$/, '').trim()
const partOf = (line: string): Part | undefined => parts[bare(line).toLowerCase() as keyof typeof parts]
const teller = /^Зі слів (?=\p{Lu})[^«»]{2,140}[^«».]$/u

/** Every quotation stands by itself. What is said around it stays a plain line, so no word is lost. */
function linesOf(line: string): Memory['lines'] {
  const [whole, words = '', aside] = /^[-–—•]?\s*«([^«»]*(?:«[^«»]*»[^«»]*)*)»[.,;]?(?:\s*\((.+)\)\.?)?$/.exec(line) ?? []
  return [whole ? { words, quoted: true, ...(aside && { aside }) } : { words: line, quoted: false }]
}
function remember(memories: Memory[], line: string) {
  const head = bare(line)
  if (teller.test(head) || /^Зі слів [^«»]+:$/.test(line)) memories.push({ head, lines: [] })
  else {
    if (!memories.length) memories.push({ head: '', lines: [] })
    memories.at(-1)?.lines.push(...linesOf(line))
  }
}
/** Undefined for a note without these headings: it is shown as it always was. */
export function loreIn(notes: string): Lore | undefined {
  const lines = notes.split('\n').map((line) => line.trim())
  if (!lines.some(partOf)) return undefined
  const lore: Lore = { life: [], memories: [], research: [] }
  let part: Part = 'life'
  for (const line of lines) {
    const next = partOf(line)
    if (next) part = next
    else if (line && part === 'memories') remember(lore.memories, line)
    else if (line && part !== 'memories') lore[part].push(line)
  }
  return lore
}

const stem = (word: string) => word.toLowerCase().replace(/(?<=ськ|цьк)(ий|а)$|[аеиіїйоуюяь]$/u, '')
/** Whether the word is this name in the genitive: "Ганни" for "Ганна", "Петра" for "Петро". */
function bends(word: string, name: string, endings: RegExp) {
  const [said, base] = [word.toLowerCase(), stem(name)]
  return base.length > 1 && said.startsWith(base) && endings.test(said.slice(base.length))
}
const given = { F: /^[иії]$/, M: /^[аяу]$/ }
const family = { F: /^(|[аоя]|ої)$/, M: /^(|[аяу]|ого)$/ }
const surname = (person: Node | undefined) => person?.display_name.split(/\s+/).at(-1) ?? ''

/** "(з Третяків)" after the name tells which house she was born in. */
const houseIn = (head: string) => (/^[^,]*\(зі? (\p{Lu}\p{L}+)(?:ів|их)\)/u.exec(head)?.[1] ?? '').toLowerCase()

/** Who told it. A wife may be called by the name of her husband. When several people fit, nobody is named. */
export function tellerOf(graph: Graph, head: string): { id: string; name: string } | undefined {
  const name = /^Зі слів (\p{Lu}[\p{L}’'-]+(?: \p{Lu}[\p{L}’'-]+)+)/u.exec(head)?.[1]
  const words = name?.split(' ') ?? []
  const [first = '', last = ''] = [words[0], words.at(-1)]
  if (!name) return undefined
  const house = houseIn(head)
  const fits = [...graph.values()].filter((person) => {
    if (!surname(person).toLowerCase().startsWith(house)) return false
    const sex = person.sex === 'F' ? 'F' : 'M'
    if (!bends(first, person.display_name.split(/\s+/)[0] ?? '', given[sex])) return false
    const names = [person, ...[...person.partners].map((id) => graph.get(id))].map(surname)
    return names.some((one) => bends(last, one, family[sex]))
  })
  const [only] = fits
  return only && fits.length === 1 ? { id: only.id, name } : undefined
}
