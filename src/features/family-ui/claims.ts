/** What the words of a record claim about somebody's age. */
const letters = (text: string) => text.toLowerCase().replace(/[’'ʼ`]/g, '')
/** One name has many spellings: a priest wrote Симеон where the family says Семен. */
const variants = [
  ...['юрі|георг', 'семен|симеон', 'остап|євстах|євстаф', 'бартол|варфол', 'матві|матей|матея', 'йосиф|йосип|осип'],
  ...['степан|стефан', 'гнат|ігнат', 'ілл|ільк', 'олен|гелен', 'теодор|федор|федір', 'теодос|теодоз|федос'],
  ...['параск|пракс', 'тетян|татіан|татьян', 'ганн|анн', 'євдок|явдох', 'євфроз|єфрос|єфроз|фрозин', 'костян|кость|константин'],
  ...['демян|даміан', 'лев|леон', 'гаврил|гавриї', 'григор|гриц|гринь', 'филип|пилип', 'ксен|оксан', 'домік|доміц', 'анаст|настас'],
].map((one) => one.split('|'))
function stemOf(name: string) {
  const word = letters(name)
  const same = variants.findIndex((forms) => forms.some((form) => word.startsWith(form)))
  return same < 0 ? word.slice(0, Math.max(3, word.length - 2)) : same
}
/** Where a given name stands in the text for the first time, or -1. */
function placeOf(name: string, text: string) {
  const stem = stemOf(name)
  for (const { 0: word, index } of text.matchAll(/\p{Lu}[\p{L}’'ʼ]+/gu)) {
    const other = stemOf(word)
    if (other === stem || (typeof stem === 'string' && letters(word).startsWith(stem))) return index
  }
  return -1
}
const parts: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 }
const numberOf = (text: string) =>
  Number.parseFloat(text.replace(',', '.')) + (parts[text.at(-1) ?? ''] ?? 0)
const count = String.raw`(?<![\d.,/])\d{1,3}(?:[.,]\d|[½¼¾])?`
const aged = new RegExp(
  String.raw`(обоє[^.;]{0,30}? )?(близько |імовірно )?(${count})( \[\?\])?(?:,? (?:і|й|та) (${count})( \[\?\])?)? (?:\[\?\] )?(?:років|роки|рік|р\.(?= \(\d{4}))( \[\?\])?(?! [а-яіїєґ]* ?тому)`,
  'giu',
)
interface Age {
  years: number
  at: number
}
/** Ages in the order they stand in. A number the reader was not sure of makes the whole record say nothing. */
function agesIn(text: string): Age[] | undefined {
  const found: Age[] = []
  for (const { 1: each, 2: near, 3: one = '', 4: unsure, 5: other = each && one, 6: both, 7: last, index } of text.matchAll(aged)) {
    if (near ?? unsure ?? both ?? last) return undefined
    found.push({ years: numberOf(one), at: index })
    if (other) found.push({ years: numberOf(other), at: index })
  }
  return found
}
const given = (name: string) => name.trim().split(/\s+/)[0] ?? ''
/** The age of the one who died. Only a record of a death that names this very person counts. */
export function ageAtDeath(text: string, name: string) {
  const ages = agesIn(text)
  if (ages?.length !== 1 || !/помер|похован/.test(text) || /наречен|шлюб|одруж/i.test(text)) return undefined
  return placeOf(given(name), text) < 0 ? undefined : ages[0]?.years
}
/** The ages of a couple at their wedding, in the order of the names. Books put the age of the groom and the bride beside their names. */
export function agesAtWedding(text: string, names: [string, string]): [number, number] | undefined {
  const [first, second, more] = agesIn(text) ?? []
  const [one = -1, other = -1] = names.map((name) => placeOf(given(name), text))
  if (!first || !second || more || Math.min(one, other) < 0 || one === other) return undefined
  return one < other ? [first.years, second.years] : [second.years, first.years]
}
