import assert from 'node:assert/strict'
import { test } from 'node:test'
import { count, library, search } from '../src/features/family-ui/books.ts'
import { chronicle, nameOf, placeInWords, placesOf, standing, vowed } from '../src/features/family-ui/chapters.ts'
import { dateFrom, dateInWords } from '../src/features/family-ui/dates.ts'
import {
  aboutFrom,
  addressFrom,
  eventFrom,
  flat,
  movedOut,
  photoFrom,
  pictured,
  relativeFrom,
  unchanged,
  without,
} from '../src/features/family-ui/draft.ts'
import { inTime, yearsAt } from '../src/features/family-ui/homes.ts'
import { evidenceOf, inWords, proposalOf, rowsOf, uploadsOf } from '../src/features/family-ui/proposal.ts'
import { piecesOf, siteOf, webFrom } from '../src/features/family-ui/web.ts'
import { occasions, other, ownName, recorded, sought } from '../src/features/family-ui/occasions.ts'
import { notesFor } from '../src/features/family-ui/region.ts'

const picture = (path: string, title: string | null, more: object = {}) => ({
  ...{ id: path, path, title, kind: 'photo' as const, revision: 0, description: null, date_text: null },
  ...{ events: [], people: [], ...more },
})
const event = (id: string, kind: string, date_text: string | null, place: string | null = null) => ({
  ...{ id, kind, date_text, place },
  ...{ title: null, region: null, notes: null, family_id: null },
})

void test('dates survive the way into words and back', () => {
  for (const date of [
    '1890',
    'ABT 1890',
    'BEF 3 FEB 1890',
    'AFT MAR 1901',
    '22 AUG 1993',
    'NOV 1810',
    'BET 1890 AND 1895',
    'FROM 1835 TO 1843',
    'FROM 3 MAY 1835 TO JUN 1843',
  ])
    assert.equal(dateFrom(dateInWords(date) ?? ''), date, date)
  assert.equal(dateInWords('22 AUG 1993'), '22 серпня 1993')
  assert.equal(dateInWords('BEF 1890'), 'до 1890 року')
})
void test('people write dates in their own way', () => {
  assert.equal(dateFrom('22.08.1993'), '22 AUG 1993')
  assert.equal(dateFrom('08.1993'), 'AUG 1993')
  assert.equal(dateFrom('Липень 1975 року'), 'JUL 1975')
  assert.equal(dateFrom('бл. 1890 р.'), 'ABT 1890')
  for (const wrong of ['', 'давно', '31.02.1990', '1.13.1990', 'між 1890 і колись', '22 1993'])
    assert.equal(dateFrom(wrong), undefined, wrong)
})
void test('places read as places', () => {
  assert.equal(placeInWords('Україна\nс.Вигадка, Район'), 'с. Вигадка, Район')
  assert.equal(placeInWords('Україна'), 'Україна')
})
void test('a baptism without a date follows the birth', () => {
  const lived = [
    event('c', 'CHR', null, 'Вигадка'),
    event('m', 'MARR', '1925'),
    event('b', 'BIRT', '2 FEB 1901'),
    event('d', 'DEAT', null, 'Вигадка'),
  ]
  const { chapters } = chronicle(lived, [], () => false)
  assert.deepEqual(chapters.map(({ key }) => key), ['b', 'c', 'm', 'd'])
})
void test('a life is told in order, with photographs in their time', () => {
  const { chapters, undated, papers } = chronicle(
    [
      event('d', 'DEAT', '1980'),
      event('b', 'BIRT', null, 'Вигадка'),
      event('m', 'MARR', 'JUN 1925'),
      event('e', 'BURI', null),
    ],
    [
      picture('a/full.webp', 'IMG_19500714_1'),
      picture('b/full.webp', 'липень 1950'),
      picture('c/full.webp', 'new'),
      picture('documents/d/full.webp', null, { kind: 'document', events: ['e'] }),
      picture('documents/f/full.webp', 'Атестат', { kind: 'document' }),
      picture('g/full.webp', 'IMG_19500714_2', { description: 'Весілля сусідів', date_text: '1925', events: ['x'] }),
    ],
    () => false,
  )
  assert.deepEqual(
    chapters.map(({ name }) => name),
    ['Народження', 'Світлини', 'Шлюб', 'Світлини', 'Смерть', 'Поховання'],
  )
  assert.equal(chapters[3]?.photos.length, 2)
  assert.equal(undated.length, 1)
  assert.equal(chapters[5]?.photos[0]?.path, 'documents/d/full.webp')
  assert.equal(papers[0]?.taken, 'Атестат')
})
void test('history is told only in its own year and land, and never repeats', () => {
  const at = (key: string, year: string, place = 'Україна, с.Вигадане') => ({ key, year, place })
  const told = (...moments: ReturnType<typeof at>[]) => [...notesFor(moments, []).keys()]
  assert.deepEqual(told(at('a', '1848'), at('b', '1848')), ['a'])
  assert.deepEqual(told(at('near', '1849'), at('about', 'бл. 1848'), at('either', '1848/1849')), [])
  assert.deepEqual(told(at('abroad', '1907', 'США'), at('nowhere', '1907', ''), at('east', '1907', 'Україна, Запоріжжя')), [])
})

void test('what happens once is offered once, and a life has more in it than dates', () => {
  const offered = (...kinds: string[]) =>
    occasions(
      kinds.map((kind) => ({ kind, family_id: kind === 'MARR' ? 'f' : null })),
      [{ family_id: 'f', partner: 'Вигадана Людина' }],
    ).flatMap(({ all }) => all)
  const labels = (...kinds: string[]) => offered(...kinds).map(({ label }) => label)
  assert.ok(['Народження', 'Шлюб: Вигадана Людина', 'Навчання', 'Поховання'].every((one) => labels().includes(one)))
  const rest = labels('BIRT', 'MARR', 'DEAT', 'EVEN')
  assert.ok(!['Народження', 'Шлюб: Вигадана Людина', 'Смерть'].some((one) => rest.includes(one)) && rest.includes('Навчання'))
  assert.ok(rest.includes('Вінчання: Вигадана Людина'))
  const parts = occasions([], [])
  const find = (term: string) => sought(parts, term).flatMap(({ all }) => all.map(({ label }) => label))
  assert.deepEqual([find('арм'), find('весілля'), find('служба вій')], [['Служба у війську'], [], ['Служба у війську']])
  assert.equal(ownName(parts, ' навчання '), '')
  assert.equal(ownName(parts, ' Грав  на скрипці '), 'Грав на скрипці')
  const school = offered().find(({ label }) => label === 'Навчання')
  assert.ok(school)
  const { changes, wrong } = eventFrom(school, (key) => (key === 'date' ? '1924' : ''))
  assert.deepEqual([wrong, changes?.events?.[0]?.to?.title, changes?.events?.[0]?.kind], [[], 'Навчання', 'EVEN'])
})
void test('an event the list does not have is named in the form, whatever was typed before', () => {
  const sent = (said: string, title = '') => eventFrom(other(title), (key) => (key === 'title' ? said : ''))
  assert.deepEqual(sent('', 'Гра в хорі').wrong, ['title'])
  const { wrong, changes } = sent(' Гра в міському хорі ', 'Гра в хорі')
  assert.deepEqual([wrong, changes?.events?.[0]?.kind, changes?.events?.[0]?.to?.title], [[], 'EVEN', 'Гра в міському хорі'])
})
void test('what stands on the page already is told of, not offered again', () => {
  const [all, left] = [occasions([], []), occasions([event('b', 'BIRT', '1901')], [])]
  assert.deepEqual([recorded(all, left, 'народ'), recorded(all, left, 'школа'), recorded(all, left, ' ')], [['Народження'], [], []])
})
void test('every event of the list can be sent, and the archive knows its kind and name', () => {
  const list = occasions([], [{ family_id: 'f' }]).flatMap(({ all }) => all)
  assert.equal(new Set(list.map(({ label }) => label)).size, list.length)
  for (const one of list) {
    const { wrong, changes } = eventFrom(one, (key) => (key === 'date' ? '1924' : ''))
    const [told] = changes?.events ?? []
    assert.deepEqual(wrong, [], one.label)
    assert.ok(told && ['BIRT', 'CHR', 'MARR', 'DEAT', 'BURI', 'EVEN'].includes(told.kind), one.label)
    // The same that the database asks: an own name for other events, only the vows for a wedding.
    const title = told.to?.title ?? null
    assert.ok({ EVEN: !!title, MARR: title === null || title === 'Вінчання' }[told.kind] ?? title === null, one.label)
    assert.equal(told.family_id, told.kind === 'MARR' ? 'f' : undefined, one.label)
  }
})
void test('a new event of which nothing is told would not be seen on the page', () => {
  const wrong = (kind: string, said: Record<string, string> = {}) => eventFrom({ kind, family_id: null }, words(said)).wrong
  assert.deepEqual([wrong('BIRT'), wrong('BURI'), wrong('DEAT')], [['bare'], ['bare'], []])
  assert.deepEqual([wrong('BIRT', { place: 'с.Вигадане' }), wrong('BIRT', { date: 'колись' })], [[], ['date']])
})
void test('a couple marries once, in church and at the registry', () => {
  const wed = (id: string, place: string | null, family_id = 'f') => ({ ...event(id, 'MARR', '1950', place), family_id })
  const names = (...events: ReturnType<typeof wed>[]) => vowed(events).map(nameOf)
  assert.deepEqual(names(wed('a', 'Україна, церква, м.Вигадане'), wed('b', null)), ['Вінчання', 'Шлюб'])
  // One record alone, or the wedding of another couple, stays as it was.
  assert.deepEqual(names(wed('a', 'церква'), wed('b', null, 'g')), ['Шлюб', 'Шлюб'])
  const left = (...events: ReturnType<typeof wed>[]) =>
    occasions(events, [{ family_id: 'f' }]).flatMap(({ all }) => all).filter(({ kind }) => kind === 'MARR').map(({ label }) => label)
  assert.deepEqual([left(), left(wed('a', 'церква')), left(wed('b', null)), left(wed('a', 'церква'), wed('b', null))], [['Шлюб', 'Вінчання'], ['Шлюб'], ['Вінчання'], []])
})
void test('the vows in church keep their name on the way to the archive', () => {
  const sent = (...form: Parameters<typeof eventFrom>) => eventFrom(...form).changes?.events?.[0]
  const told = sent({ kind: 'MARR', family_id: 'f', title: 'Вінчання' }, () => '')
  assert.equal(told?.to?.title, 'Вінчання')
  const known = { ...event('a', 'MARR', '1950'), family_id: 'f', title: 'Вінчання' }
  const words: Record<string, string> = { place: 'с.Вигадане', date: '1950' }
  const moved = sent(known, (key) => words[key] ?? '')
  assert.deepEqual([moved?.was?.title, moved?.to?.title], ['Вінчання', 'Вінчання'])
})
void test('a home is not a church, a wedding or a whole country', () => {
  const at = (kind: string, place: string, title: string | null = null) => ({ ...event(kind + place, kind, '1900', place), title })
  const homes = (...events: ReturnType<typeof at>[]) => placesOf(events).map(({ place }) => place)
  assert.deepEqual(homes(at('BIRT', 'Україна'), at('MARR', 'Україна, с.Вигадане'), at('BIRT', 'Україна, церква, с.Вигадане')), [])
  assert.deepEqual(homes(at('BIRT', 'Україна, с.Вигадане'), at('EVEN', 'м.Інше', 'Переїзд'), at('EVEN', 'Табір', 'Полон')), ['с. Вигадане', 'м. Інше'])
})
void test('a new event may bring a picture of itself, and then it needs a date', () => {
  const event = { kind: 'EVEN', family_id: null, title: 'Навчання' }
  const from = (date: string, words?: string) => pictured(eventFrom(event, (key) => (key === 'date' ? date : '')), words)
  const changes = from('1924', 'Вигаданий клас').changes?.('proposals/a/b/full.webp')
  assert.deepEqual(changes?.events?.[0]?.picture, { path: 'proposals/a/b/full.webp', description: 'Вигаданий клас' })
  assert.deepEqual([from('', 'Вигаданий клас').wrong, from('').wrong], [['year'], []])
  const proposal = proposalOf('edit', changes)
  assert.deepEqual(uploadsOf(proposal), ['proposals/a/b/full.webp'])
  assert.equal(from('1924').changes?.('').events?.[0]?.picture, undefined)
})
void test('the nearest story of the exact place and year is told, one for a year', () => {
  const place = 'Україна, с.Вигадане'
  const story = (scope: string, text: string, from = 1848, to = from) => ({
    ...{ places: [place], from_year: from, to_year: to, scope, story: text },
    ...{ source_name: 'Вигадане джерело', source_url: 'https://example.invalid' },
  })
  const at = (key: string, year: string, where = place) => ({ key, year, place: where })
  const all = [story('region', 'край'), story('village', 'село'), story('village', 'міст', 1865, 1866), story('village', 'доба', 1870, 1880)]
  const told = (...moments: ReturnType<typeof at>[]) => [...notesFor(moments, all)].map(([key, { text }]) => key + ' ' + text)
  assert.deepEqual(told(at('a', '1848'), at('b', '1848')), ['a село'])
  assert.deepEqual(told(at('a', '1865'), at('b', '1866')), ['a міст'])
  assert.deepEqual(told(at('a', '1875'), at('b', 'бл. 1865'), at('c', '1865', 'Україна, с.Інше')), [])
})
const words =
  (said: Record<string, string>) =>
  (key: string): string =>
    said[key] ?? ''
const proof = 'СТАТУС: ПІДТВЕРДЖЕНО документом. Була кравчинею.'
void test('a name and notes: only what was touched changes, and the mark of proof stays', () => {
  const known = { name: 'Вигадана Людина', notes: proof }
  const read = (notes: string, name = known.name) => words({ name, notes })
  assert.deepEqual(aboutFrom(known, read(standing(proof).text)), { wrong: [] })
  const { changes } = aboutFrom(known, read('Була вчителькою.'))
  assert.equal(changes?.person?.notes?.to, 'СТАТУС: ПІДТВЕРДЖЕНО документом. Була вчителькою.')
  assert.equal(changes.person.display_name, undefined)
  assert.deepEqual(aboutFrom(known, read('', ' ')).wrong, ['name'])
})
void test('an event keeps the exact words of the record until someone changes them', () => {
  const birth = event('b', 'BIRT', 'ABT 1890', 'Україна\nВигадка')
  const shown = { date: inWords(birth.date_text), place: flat(birth.place) }
  assert.deepEqual(eventFrom(birth, words(shown)), { wrong: [] })
  const was = { date_text: 'ABT 1890', place: 'Україна\nВигадка', notes: null, region: null }
  assert.deepEqual(eventFrom(birth, words({ ...shown, date: '3 лютого 1891', region: 'Повінь' })).changes, {
    events: [{ id: 'b', kind: 'BIRT', was, to: { ...was, date_text: '3 FEB 1891' } }],
  })
  assert.deepEqual(eventFrom(birth, words({ ...shown, date: 'колись' })).wrong, ['date'])
  assert.deepEqual(without(birth).events, [{ id: 'b', kind: 'BIRT', was, remove: true }])
})
void test('an event of no other kind needs a name, and a wedding knows its family', () => {
  const own = { kind: 'EVEN', family_id: null }
  assert.deepEqual(eventFrom(own, words({ date: '1912' })).wrong, ['title'])
  assert.equal(eventFrom(own, words({ title: 'Служба' })).changes?.events?.[0]?.to?.title, 'Служба')
  assert.equal(eventFrom({ kind: 'MARR', family_id: 'f' }, words({})).changes?.events?.[0]?.family_id, 'f')
})
void test('homes have years that may be unknown', () => {
  const home = { id: 'h', address: 'Вигадка', from_date: 'ABT 1950', to_date: null }
  const shown = { address: 'Вигадка', from_date: inWords('ABT 1950') }
  assert.deepEqual(addressFrom(home, words(shown)), { wrong: [] })
  const { changes } = addressFrom(home, words({ ...shown, to_date: '1972' }))
  assert.deepEqual(changes?.addresses?.[0]?.to, { address: 'Вигадка', from_date: 'ABT 1950', to_date: '1972' })
  assert.deepEqual(addressFrom(undefined, words({ to_date: 'колись' })).wrong, ['address', 'to_date'])
  assert.equal(movedOut(home).addresses?.[0]?.remove, true)
  assert.deepEqual([yearsAt('1950', '1972'), yearsAt('1950', null), yearsAt(null, null)], ['1950 – 1972', 'з 1950', ''])
  const later = { ...home, id: 'l', from_date: '1980' }
  const unknown = { ...home, id: 'u', from_date: null }
  assert.deepEqual(
    inTime([unknown, later, home]).map(({ id }) => id),
    ['h', 'l', 'u'],
  )
})
void test('a photograph is refused without a description, a time or an event', () => {
  const tied = { kind: 'photo' as const, people: [{ name: 'Сусід', x: 0.5, y: 0.5 }], events: ['m'] }
  assert.deepEqual(photoFrom(words({}), { ...tied, events: [] }).wrong, ['description', 'taken', 'events'])
  assert.deepEqual(photoFrom(words({ description: 'Свято', taken: 'колись' }), tied).wrong, ['taken'])
  const { wrong, changes } = photoFrom(words({ description: ' Свято ', taken: 'липень 1975' }), tied)
  assert.deepEqual(wrong, [])
  assert.deepEqual(changes, { ...tied, description: 'Свято', date_text: 'JUL 1975' })
})
void test('a relative needs only a name', () => {
  const { wrong, changes } = relativeFrom({ link: 'child', sex: 'F' }, words({ name: ' Нова  Людина ', born: '1980' }))
  assert.deepEqual(wrong, [])
  assert.equal(changes?.name, 'Нова Людина')
  assert.deepEqual(changes.events, [{ kind: 'BIRT', date_text: '1980', place: null }])
  assert.deepEqual(relativeFrom({ link: 'child' }, words({ died: 'колись' })).wrong, ['name', 'died'])
})
const names = { person: (id: string) => `Людина ${id}`, event: () => 'Шлюб, 1925', family: () => 'Батько і Мати' }
void test('a proposal says field by field what it changes', () => {
  const was = { ...{ revision: 0, kind: 'photo', description: 'Свято', date_text: '1925' }, events: ['m'], people: ['a'], names: [] }
  const to = { ...{ kind: 'photo', description: 'Свято', date_text: '1925', events: ['m'] }, people: [{ id: 'a' }, { name: 'Сусід' }] }
  assert.deepEqual(rowsOf(proposalOf('photo', { id: 'p', was, to }), names), [
    { what: 'Світлина, люди не з дерева', was: '', to: 'Сусід' },
  ])
  const moved = { addresses: [{ to: { address: 'Вигадка', from_date: '1950' } }] }
  assert.deepEqual(rowsOf(proposalOf('edit', { evidence: 'x', ...moved }), names), [
    { what: 'Адреса (нова)', was: '', to: 'Вигадка, з 1950' },
  ])
})
void test('an address of a record is taken as people paste it, and nothing else passes for one', () => {
  const ark = 'https://www.familysearch.org/ark:/61903/3:1:AAAA-BBBB?i=12&cat=345'
  assert.equal(webFrom(` ${ark} `), ark)
  assert.equal(webFrom('www.familysearch.org/ark:/61903/1'), 'https://www.familysearch.org/ark:/61903/1')
  assert.equal(webFrom('https://example.org/a(1)'), 'https://example.org/a(1%29')
  for (const bad of ['', 'метрична книга', 'javascript:alert(1)', 'data:text/html,x', 'ftp://example.org', 'https://me:secret@example.org', 'http://localhost/x', 'https://example.org/a b'])
    assert.equal(webFrom(bad), undefined, bad)
  assert.equal(siteOf(ark), 'familysearch.org')
})
void test('addresses among words can be opened, and the full stop after them is not a part of them', () => {
  assert.deepEqual(piecesOf('Запис 5, https://www.example.org/x?y=1. Далі'), [
    { text: 'Запис 5, ' },
    { text: 'example.org', address: 'https://www.example.org/x?y=1' },
    { text: '. Далі' },
  ])
  assert.deepEqual(piecesOf('Лише слова'), [{ text: 'Лише слова' }])
})
void test('a link alone proves an event and changes nothing in it', () => {
  const event = { ...{ id: 'e', kind: 'BIRT', title: null, region: null, date_text: '1890', place: 'Вигадка' }, notes: null, family_id: null }
  const document = { url: 'https://example.org/1', description: 'Метричний запис' }
  const proposal = proposalOf('edit', { evidence: 'x', document, ...unchanged(event) })
  assert.deepEqual(rowsOf(proposal, names), [{ what: 'Документ', was: '', to: 'Метричний запис. https://example.org/1' }])
  assert.deepEqual(uploadsOf(proposal), [])
})
void test('the administrator sees who the other parent of a child is', () => {
  const child = { evidence: '', link: 'child', sex: 'F', name: 'Нова Людина', partner_id: 'b' }
  assert.deepEqual(rowsOf(proposalOf('relative', child), names), [
    { what: 'Нова людина, донька', was: '', to: 'Нова Людина' },
    { what: 'Другий з батьків', was: '', to: 'Людина b' },
  ])
})
void test('a proposal of an unknown shape is still shown', () => {
  assert.deepEqual(proposalOf('photo', { strange: 1 }), { kind: 'words', changes: { evidence: 'Цю пропозицію не вдалося прочитати.' } })
  assert.deepEqual(proposalOf('correction', { note: 'слово' }), { kind: 'words', changes: { evidence: 'слово' } })
})

const people = (...ids: string[]) =>
  new Map(
    ids.map((id) => [
      id,
      {
        ...{ id, display_name: `Людина ${id}`, parents: new Set<string>(), children: new Set<string>() },
        ...{ partners: new Set(ids.filter((other) => other !== id)), families: new Set(['f']) },
        founded: new Map([['f', 'husband' as const]]),
      },
    ]),
  )
const source = (id: string, title: string) => ({ id, title, author: null, publication: null, notes: null })
void test('the archive names books for a reader and joins what is said twice', () => {
  const quote = { source_text: null, notes: null, person_id: null, family_id: null }
  const page = 'шлюб № 11, кадр 277. https://example.invalid/scan'
  const groups = library(
    [source('s', 'ВИГА 1/2/3, Метрична книга, Вигадка, шлюби, 1840-1850'), source('t', 'Спогади Людини')],
    [
      { ...quote, id: '1', page, source_id: 's', events: { kind: 'MARR', person_id: null, family_id: 'f' } },
      { ...quote, id: '2', page, source_id: 's', family_id: 'f', events: null },
      { ...quote, id: '3', page: 'кадр 5', source_id: 's', person_id: 'a', events: null },
    ],
    people('a', 'b'),
  )
  assert.deepEqual(
    groups.map(({ name }) => name),
    ['Метричні книги', 'Спогади'],
  )
  const [book] = groups[0]?.books ?? []
  assert.equal(book?.years, '1840-1850')
  assert.equal(book.name, 'Вигадка, шлюби')
  assert.equal(book.people, 2)
  assert.equal(book.entries.length, 2)
  const wedding = book.entries.find(({ scan }) => scan)
  assert.equal(wedding?.scan, 'https://example.invalid/scan')
  assert.deepEqual(
    wedding.people.map(({ facts }) => facts),
    [['шлюб'], ['шлюб']],
  )
  assert.equal(search(groups, 'людина b')[0]?.books[0]?.entries.length, 1)
  assert.equal(search(groups, 'вигадка')[0]?.books[0]?.entries.length, 2)
  assert.deepEqual(search(groups, 'немає такого'), [])
  assert.equal(count(22, ['запис', 'записи', 'записів']), '22 записи')
})

void test('a document that speaks for itself is named once', () => {
  const document = { url: 'https://www.familysearch.org/ark:/61903/3:1:TEST', description: 'Запис про хрещення' }
  const told = (evidence: string) => evidenceOf(proposalOf('edit', { evidence, document, person: {} }))
  assert.equal(told('Запис про хрещення'), '')
  assert.equal(told('Розповіла бабуся'), 'Розповіла бабуся')
})
