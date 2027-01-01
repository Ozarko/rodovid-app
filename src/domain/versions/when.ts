/** The earliest and the latest day a date can mean, counted in days. */
export interface Span {
  from: number
  to: number
  /** Both ends are one known day. */
  exact: boolean
}
export const year = 372
const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const about = 5 * year

function point(text: string): Span | undefined {
  const match = /(?:(\d{1,2}) )?(?:([A-Z]{3}) )?(\d{4})/.exec(text)
  if (!match) return undefined
  const [, day, name, at] = match
  const start = Number(at) * year
  const month = months.indexOf(name ?? '')
  if (month < 0) return { from: start, to: start + year - 1, exact: false }
  const first = start + month * 31
  return day ? { from: first + Number(day), to: first + Number(day), exact: true } : { from: first + 1, to: first + 31, exact: false }
}
export function spanOf(date: string | null | undefined): Span | undefined {
  const text = date?.toUpperCase() ?? ''
  const two = /^(?:BET|FROM) (.+?) (?:AND|TO) (.+)$/.exec(text)
  if (two) {
    const [from, to] = [point(two[1] ?? ''), point(two[2] ?? '')]
    return from && to && { from: from.from, to: to.to, exact: false }
  }
  const one = point(text)
  return one && loose(text, one)
}
function loose(text: string, one: Span): Span {
  if (/^(BEF|TO )/.test(text)) return { from: -Infinity, to: one.to, exact: false }
  if (/^(AFT|FROM)/.test(text)) return { from: one.from, to: Infinity, exact: false }
  if (/^(ABT|EST|CAL|INT)/.test(text)) return { from: one.from - about, to: one.to + about, exact: false }
  return one
}
