const months = 'січень лютий березень квітень травень червень липень серпень вересень жовтень листопад грудень'.split(
  ' ',
)
const ofMonth = 'січня лютого березня квітня травня червня липня серпня вересня жовтня листопада грудня'.split(' ')
const codes = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ')
const point = /(?:(\d{1,2})\s+)?(?:([A-Z]{3})\s+)?(\d{3,4})/
const doubts: Record<string, string> = {
  ABT: 'близько ',
  CAL: 'близько ',
  EST: 'близько ',
  BEF: 'до ',
  AFT: 'після ',
  TO: 'до ',
  FROM: 'від ',
}

function wordsOf(text: string, bound: boolean) {
  const [, day, code = '', year = ''] = point.exec(text) ?? []
  const month = codes.indexOf(code)
  if (month < 0) return bound ? `${year} року` : year
  if (day) return `${String(Number(day))} ${ofMonth[month] ?? ''} ${year}`
  return `${(bound ? ofMonth : months)[month] ?? ''} ${year}`
}
function stretchOf(text: string) {
  const [, start, from, to] = /^(BET|FROM)\s+(.*?)\s+(?:AND|TO)\s+(.*)$/.exec(text) ?? []
  if (!from || !to) return undefined
  return start === 'BET' ? `між ${wordsOf(from, false)} і ${wordsOf(to, false)}` : `від ${wordsOf(from, true)} до ${wordsOf(to, true)}`
}
/** A GEDCOM date in plain words: "BEF 3 FEB 1890" is "до 3 лютого 1890". */
export function dateInWords(date: string | null) {
  const text = (date ?? '')
    .replace(/@#[^@]*@/g, ' ')
    .toUpperCase()
    .trim()
  if (!point.test(text)) return undefined
  const two = stretchOf(text)
  if (two) return two
  const doubt = doubts[/^[A-Z]+/.exec(text)?.[0] ?? '']
  return (doubt ?? '') + wordsOf(text, !!doubt)
}
/** A number to put dates in order. */
export function dayOf(date: string | null) {
  const [, day = 0, code = '', year] = point.exec((date ?? '').replace(/@#[^@]*@/g, ' ').toUpperCase()) ?? []
  return year ? Number(year) * 10_000 + (codes.indexOf(code) + 1) * 100 + Number(day) : undefined
}

const spoken: [RegExp, string][] = [
  [/^(близько|приблизно|бл\.?)\s+/, 'ABT '],
  [/^до\s+/, 'BEF '],
  [/^після\s+/, 'AFT '],
]
const valid = (day: number, month: number, year: number) => {
  const date = new Date(Date.UTC(year, month, day))
  return date.getUTCMonth() === month && date.getUTCDate() === day
}
function pointFrom(text: string) {
  if (/^\d{3,4}$/.test(text)) return text
  const [, day, digits, word, year = ''] =
    /^(?:(\d{1,2})[.\s/]+)?(?:(\d{1,2})|(\p{L}{3,}))[.\s/]+(\d{3,4})$/u.exec(text) ?? []
  const month = word ? months.findIndex((_, i) => [months[i], ofMonth[i]].includes(word)) : Number(digits) - 1
  const code = codes[month]
  if (!code || (day && !valid(Number(day), month, Number(year)))) return undefined
  return [day && String(Number(day)), code, year].filter(Boolean).join(' ')
}
const stretches: [RegExp, string, string][] = [
  [/^між (.+) (?:і|й|та) (.+)$/, 'BET', 'AND'],
  [/^від (.+?)(?: року)? до (.+)$/, 'FROM', 'TO'],
]
/** The way back: "близько 1890" or "22.08.1993" as a GEDCOM date. Undefined when the words are not understood. */
export function dateFrom(words: string): string | undefined {
  const text = words
    .toLowerCase()
    .replace(/\s*(року|році|рік|р\.)$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  for (const [both, start, middle] of stretches) {
    const [, from, to] = both.exec(text) ?? []
    if (!from || !to) continue
    const ends = [pointFrom(from), pointFrom(to)]
    return ends[0] && ends[1] ? `${start} ${ends[0]} ${middle} ${ends[1]}` : undefined
  }
  const [said, code] = spoken.find(([start]) => start.test(text)) ?? [/^/, '']
  const point = pointFrom(text.replace(said, ''))
  return point && code + point
}
