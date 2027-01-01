/** One thing somebody said, word for word, and when. */
export interface Saying {
  words: string
  /** The day, and the question when there was one. */
  when?: string
}
/** What was said at one time, and who told it and who wrote it down. */
export interface Talk {
  sayings: Saying[]
  by: string
}
export interface Told {
  /** What the research says itself. */
  text: string
  /** What the family tells, retold by the research. */
  tales: string[]
  /** What the family said, word for word. */
  talks: Talk[]
}

const family = /^ЗІ СЛІВ РОДИНИ, документа немає(, дослівно)?:\s*/
const saying = /^«([^»]*)»(?:\s*\(([^)]*)\))?(?:;\s*|\.\s*|$)/
const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Takes the sayings off the beginning of a line. What is left tells who spoke. */
function talkOf(line: string): Talk | undefined {
  const sayings: Saying[] = []
  let left = line
  for (let found = saying.exec(left); found; found = saying.exec(left)) {
    const [all, words = '', when] = found
    sayings.push({ words, ...(when && { when }) })
    left = left.slice(all.length)
  }
  return sayings.length ? { sayings, by: left.trim() } : undefined
}
/**
 * Parts what the family tells from what the research says. Both stay in the notes as they are written;
 * a line written otherwise stays with the research, so nothing is ever lost from the page.
 */
export function toldIn(notes: string): Told {
  const told: Told = { text: '', tales: [], talks: [] }
  const own: string[] = []
  for (const line of notes.split('\n')) {
    const [head, exact] = family.exec(line) ?? []
    const rest = line.slice(head?.length ?? 0).trim()
    const talk = exact ? talkOf(rest) : undefined
    if (talk) told.talks.push(talk)
    else if (head && !exact && rest) told.tales.push(upper(rest))
    else own.push(line)
  }
  told.text = own.join('\n').trim()
  return told
}
