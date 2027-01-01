/** The words of one record: as they stand in the book, and in Ukrainian. */
export interface Reading {
  id: string
  languages: string[]
  original: string
  translation: string
  /** What other records tell differently. */
  note: string | null
  reading_details: Detail[]
}
interface Detail {
  kind: string
  words: string
}
interface Read {
  id: string
  event_id: string | null
  citation_readings: { fits: string; readings: Reading }[]
}
export interface Word {
  text: string
  /** Whoever read the record was not sure of this word. */
  unsure?: true
}
/** Readers mark a word they are not sure of with "[?]" behind it. */
export function wordsOf(text: string): Word[] {
  return text.split(/([^\s,;:()]+) ?\[\?\]/).flatMap((part, i): Word[] => {
    if (!part) return []
    return i % 2 ? [{ text: part, unsure: true }] : [{ text: part }]
  })
}
const named = [
  ['godparents', 'Хрещені'],
  ['witnesses', 'Свідки'],
  ['midwife', 'Повитуха'],
  ['priest', 'Священник'],
  ['work', 'Заняття родини'],
  ['house', 'Хата'],
  ['cause', 'Причина смерті'],
] as const
interface Around {
  name: string
  words: string
  /** The numbers one by one, because each leads to its own page. */
  houses?: string[]
}
/** Who stood by and what else the record names, always in the same order. */
export function aroundOf(details: Detail[]) {
  return named.flatMap(([kind, name]): Around[] => {
    const words = details.filter((one) => one.kind === kind).map((one) => one.words)
    if (!words.length) return []
    if (kind === 'house') return [{ name: words.length > 1 ? 'Хати' : name, words: words.join(', '), houses: words }]
    return [{ name, words: words.join(', ') }]
  })
}
const tongues: Record<string, string> = {
  la: 'латиною',
  uk: 'українською',
  pl: 'польською',
  en: 'англійською',
  de: 'німецькою',
  ru: 'російською',
}
/** Who read the record, and how far to trust it. */
export function readBy({ languages, translation }: Pick<Reading, 'languages' | 'translation'>) {
  const work = languages.every((one) => one === 'uk') ? 'Прочитав ШІ.' : 'Прочитав і переклав ШІ.'
  return wordsOf(translation).some(({ unsure }) => unsure) ? `${work} Слова зі знаком питання читаються непевно.` : work
}
export const inTongues = (languages: string[]) =>
  languages
    .map((one) => tongues[one])
    .filter(Boolean)
    .join(' і ')
/** What a reader should know before trusting the record as a proof. */
export function doubt(fits: string) {
  if (fits === 'no') return 'Цей запис не підтверджує подію.'
  return fits === 'unsure' ? 'Не певно, що запис саме про цю людину.' : undefined
}
const trust = ['yes', 'partly', 'unsure', 'no']
/** One record often proves several events. Its words stand open once, at the first event it proves best, and are folded elsewhere. */
export function openAt(events: string[], rows: Read[]) {
  const best = new Map<string, { row: string; rank: number }>()
  for (const row of events.flatMap((event) => rows.filter(({ event_id }) => event_id === event))) {
    for (const { fits, readings } of row.citation_readings) {
      const rank = trust.indexOf(fits)
      if (rank < (best.get(readings.id)?.rank ?? trust.length)) best.set(readings.id, { row: row.id, rank })
    }
  }
  return new Set([...best.values()].map(({ row }) => row))
}
