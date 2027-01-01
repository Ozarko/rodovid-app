import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseGedcom } from '../src/domain/gedcom/parser.ts'
import { projectGedcom } from '../src/domain/gedcom/project.ts'
import { withRest } from '../src/domain/versions/also.ts'
import { cardsOf, type Cards } from '../src/domain/versions/cards.ts'
import { inOrder } from '../src/domain/versions/house.ts'
import { changesIn, kept } from '../src/domain/versions/judge.ts'
import { flawsIn, livingIn, newFlaws } from '../src/domain/versions/soundness.ts'
import { spanOf } from '../src/domain/versions/when.ts'

const none = new Set<string>()
const rowsOf = (...lines: string[]) => projectGedcom(parseGedcom(['0 HEAD', ...lines, '0 TRLR'].join('\n')), 'test')
const book = (...lines: string[]) => cardsOf(rowsOf(...lines))
const person = (id: string, ...lines: string[]) => [`0 @${id}@ INDI`, `1 NAME Особа /${id}/`, ...lines]
const between = (was: Cards, now: Cards, site = was) => changesIn({ was, site, now, flaws: newFlaws(was, now) })
const codes = (cards: Cards) => flawsIn(cards).map(({ code }) => code).filter((code) => code !== 'alone')
const home = (...lines: string[]) => ['0 @F1@ FAM', ...lines]

void test('a line added above changes the numbers of the rest, and nothing else', () => {
  const was = book(...person('A', '1 RESI', '2 DATE 1900', '2 SOUR @S1@', '3 PAGE аркуш 5'), '0 @S1@ SOUR', '1 TITL Книга')
  const now = book(...person('A', '1 OCCU коваль', '2 DATE 1890', '2 NOTE Із запису', '1 RESI', '2 DATE 1900', '2 SOUR @S1@', '3 PAGE аркуш 5'), '0 @S1@ SOUR', '1 TITL Книга')
  const changes = between(was, now)
  assert.deepEqual(changes.map(({ act, about, verdict }) => [act, about, verdict]), [['added', 'OCCU', 'take']])
})
void test('a corrected date is the same birth, and is looked at', () => {
  const [change] = between(book(...person('A', '1 BIRT', '2 DATE 1900')), book(...person('A', '1 BIRT', '2 DATE 2 MAY 1901')))
  assert.equal(change?.act, 'changed')
  assert.equal(change.verdict, 'look')
  assert.deepEqual(change.fields, [{ name: 'date', was: '1900', now: '2 MAY 1901' }])
})
void test('words that stay are taken, words that go are looked at', () => {
  assert.ok(kept('Одне. Друге.', 'Нове. Одне. Друге; третє.'))
  assert.ok(!kept('Одне. Друге.', 'Одне.'))
  const was = book(...person('A', '1 NOTE Одне.'))
  assert.equal(between(was, book(...person('A', '1 NOTE Одне. Друге.')))[0]?.verdict, 'take')
  assert.deepEqual(between(was, book(...person('A', '1 NOTE Друге.')))[0]?.reasons, ['note-rewritten'])
})
void test('nothing that disappears goes unsaid', () => {
  const was = book(...person('A', '1 BIRT', '2 DATE 1900'), ...person('B', '1 DEAT', '2 DATE 1950', '2 SOUR @S1@'), '0 @S1@ SOUR', '1 TITL Книга')
  const changes = between(was, book(...person('A'), '0 @S1@ SOUR', '1 TITL Книга'))
  assert.deepEqual(changes.map(({ card, act, about }) => [card, act, about]), [['@A@', 'gone', 'BIRT'], ['@B@', 'gone', 'card'], ['@B@', 'gone', 'DEAT']])
  assert.ok(changes.every(({ verdict }) => verdict === 'look'))
})
void test('what the family changed on the site is never silently replaced', () => {
  const was = book(...person('A', '1 BIRT', '2 DATE 1900'))
  const site = book(...person('A', '1 BIRT', '2 DATE 1902'))
  const now = book(...person('A', '1 BIRT', '2 DATE 1901'))
  const [change] = between(was, now, site)
  assert.equal(change?.verdict, 'site')
  assert.deepEqual(change.fields, [{ name: 'date', was: '1900', site: '1902', now: '1901' }])
  assert.equal(between(was, site, site)[0]?.verdict, 'look')
})
void test('godparents move to the baptism without being lost', () => {
  const rows = rowsOf(...person('A', '1 NOTE Дочка коваля. Хрещені: Іван; Марія. Хата 5.'), ...person('B', '1 NOTE Хрещені: Петро. Це його дід.', '1 CHR', '2 DATE 1850'))
  const cards = cardsOf(inOrder(rows, new Set(['@B@']), none))
  assert.equal(cards.get('@A@')?.is.note, 'Дочка коваля. Хата 5.')
  assert.equal(cards.get('@A@')?.facts[0]?.is.note, 'Хрещені: Іван; Марія.')
  assert.equal(cards.get('@B@')?.is.note, null)
  assert.equal(cards.get('@B@')?.facts[0]?.is.note, 'Хрещені: Петро. Це його дід.')
})
void test('a date among the godparents does not cut the sentence', () => {
  const told = 'Хрещені: Петро; Анна (за словами родини, 01.02.1999; сестра матері).'
  const cards = cardsOf(inOrder(rowsOf(...person('A', `1 NOTE Дочка коваля. ${told} Хата 5.`)), none, none))
  assert.equal(cards.get('@A@')?.is.note, 'Дочка коваля. Хата 5.')
  assert.equal(cards.get('@A@')?.facts[0]?.is.note, told)
})
void test('dates mean the span they can mean', () => {
  const year = 372
  assert.deepEqual(spanOf('BET 1900 AND 1905'), { from: 1900 * year, to: 1906 * year - 1, exact: false })
  assert.equal(spanOf('BEF 1900')?.from, -Infinity)
  assert.equal(spanOf('2 MAY 1901')?.exact, true)
  assert.equal(spanOf('невідомо'), undefined)
})
void test('impossible lives are found', () => {
  const two = (...dates: [string, string]) => person('A', '1 BIRT', `2 DATE ${dates[0]}`, '1 DEAT', `2 DATE ${dates[1]}`)
  assert.deepEqual(codes(book(...two('1900', '1899'))), ['died-before-birth'])
  assert.deepEqual(codes(book(...two('1800', '1910'))), ['too-long'])
  assert.deepEqual(codes(book(...two('ABT 1900', '1899'))), [])
  assert.deepEqual(codes(book(...two('1800', '1850'), '1 OCCU коваль', '2 DATE 1860')), ['after-death'])
  assert.deepEqual(codes(book(...person('A', '1 BIRT', '1 BIRT'))), ['two-of-one'])
})
void test('impossible families are found', () => {
  const family = (mother: string, ...births: string[]) =>
    book(...person('M', '1 BIRT', `2 DATE ${mother}`), ...births.flatMap((at, i) => person(`C${String(i)}`, '1 BIRT', `2 DATE ${at}`)), ...home('1 WIFE @M@', ...births.map((_, i) => `1 CHIL @C${String(i)}@`)))
  assert.deepEqual(codes(family('1900', '1905')), ['young-parent'])
  assert.deepEqual(codes(family('1800', '1870')), ['old-parent'])
  assert.deepEqual(codes(family('1800', '1 JAN 1830', '2 JAN 1830')), [])
  assert.deepEqual(codes(family('1800', '1 JAN 1830', '1 MAR 1830')), ['close-births'])
  const circle = book(...person('A'), ...person('B'), ...home('1 HUSB @A@', '1 CHIL @B@'), '0 @F2@ FAM', '1 HUSB @B@', '1 CHIL @A@')
  assert.deepEqual(codes(circle), ['circle', 'circle'])
})
void test('links that lead nowhere and people without a family are found', () => {
  const cards = book(...person('A', '1 SOUR @S9@'), ...home('1 HUSB @Z@'))
  assert.deepEqual(flawsIn(cards).map(({ code }) => code).sort(), ['alone', 'lost-kin', 'lost-source'])
})
void test('somebody is taken for living unless the years or a death say otherwise', () => {
  const cards = book(...person('A', '1 BIRT', '2 DATE 1990'), ...person('B', '1 BIRT', '2 DATE 1850'), ...person('C', '1 DEAT'), ...person('D'), ...person('E'), ...home('1 HUSB @E@', '1 CHIL @B@'))
  assert.deepEqual([...livingIn(cards, 2027)], ['@A@', '@D@'])
})
void test('a married name and a picture are not passed over', () => {
  const read = (...lines: string[]) => {
    const text = ['0 HEAD', ...person('A', ...lines), '0 TRLR'].join('\n')
    return withRest(book(...person('A', ...lines)), parseGedcom(text))
  }
  const [change] = between(read('2 SURN Коваль'), read('2 SURN Коваль', '2 _MARNM Швець', '1 OBJE', '2 FILE new.jpg'))
  assert.deepEqual(change?.fields.map(({ name }) => name), ['also', 'picture'])
  assert.equal(change.verdict, 'take')
})
void test('a link added to a page does not make it another proof', () => {
  const at = (page: string) => book(...person('A', '1 DEAT', '2 DATE 1900', '2 SOUR @S1@', `3 PAGE ${page}`), '0 @S1@ SOUR', '1 TITL Книга')
  const [change] = between(at('кадр 5'), at('кадр 5. https://example.invalid/a/very/long/address/of/a/page'))
  assert.equal(change?.sources.changed.length, 1)
  assert.deepEqual(change.reasons, [])
})
void test('a house with a longer number is another house', () => {
  assert.equal(kept('Хата 4.', 'Хата 47.'), false)
  assert.equal(kept('Хата 4.', 'Вдова. Хата 4; коваль.'), true)
})
void test('what the family took away or linked anew is not overruled', () => {
  const was = book(...person('A', '1 NOTE Коваль.'), ...person('B'), ...home('1 HUSB @A@'))
  const now = book(...person('A', '1 NOTE Коваль. Швець.'), ...person('B'), ...home('1 HUSB @A@', '1 NOTE Хата 5.'))
  const site = book(...person('B'), ...home('1 HUSB @B@'))
  assert.deepEqual(between(was, now, site).map(({ verdict, reasons }) => [verdict, ...reasons]), [['site', 'removed-on-site'], ['site', 'kin-changed-on-site']])
})
void test('an unsure year does not hide a double, and a second flaw is told beside the first', () => {
  const two = (a: string, b: string) => book('0 @A@ INDI', '1 NAME Іван /Коваль/', '1 BIRT', `2 DATE ${a}`, '0 @B@ INDI', '1 NAME Іван /Коваль/', '1 BIRT', `2 DATE ${b}`)
  assert.deepEqual(codes(two('ABT 1900', '1900')), ['double'])
  assert.deepEqual(codes(two('BEF 1900', '1890')), [])
  const late = ['1 BIRT', '2 DATE 1800', '1 DEAT', '2 DATE 1850', '1 OCCU коваль', '2 DATE 1860']
  assert.equal(newFlaws(book(...person('A', ...late)), book(...person('A', ...late, '1 OCCU швець', '2 DATE 1861'))).length, 1)
  assert.equal(spanOf('TO 1900')?.from, -Infinity)
})
void test('a place that gets its spot on a map is a change, and nothing else of it is', () => {
  const birth = ['1 BIRT', '2 DATE 1900', '2 PLAC с. Село']
  const spot = ['3 MAP', '4 LATI N49.1', '4 LONG E24.7', '3 NOTE Координати приблизні']
  const [change, ...others] = between(book(...person('A', ...birth)), book(...person('A', ...birth, ...spot)))
  assert.deepEqual(others, [])
  assert.deepEqual(change?.fields, [{ name: 'spot', was: null, now: 'N49.1 E24.7 Координати приблизні' }])
})
