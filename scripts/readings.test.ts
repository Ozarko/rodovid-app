import assert from 'node:assert/strict'
import { test } from 'node:test'
import { aroundOf, doubt, inTongues, openAt, readBy, wordsOf } from '../src/features/family-ui/readings.ts'

const reading = (id: string) => ({ id, languages: ['la'], original: 'x', translation: 'x', note: null, reading_details: [] })
const row = (id: string, event_id: string | null, ...ids: string[]) => ({
  id,
  event_id,
  citation_readings: ids.map((one) => ({ fits: 'yes', readings: reading(one) })),
})

void test('a word the reader was not sure of is marked, and no other', () => {
  assert.deepEqual(wordsOf('Мати Олена Зразкова [?], хлібороби.'), [
    { text: 'Мати Олена ' },
    { text: 'Зразкова', unsure: true },
    { text: ', хлібороби.' },
  ])
  assert.deepEqual(wordsOf('p. def. [?] Exempli'), [{ text: 'p. ' }, { text: 'def.', unsure: true }, { text: ' Exempli' }])
  assert.deepEqual(wordsOf('Bapt. [Exemplus Ficti...?].'), [{ text: 'Bapt. [Exemplus Ficti...?].' }])
})
void test('a record is told once, at the first event it proves', () => {
  const rows = [row('c', null, 'one'), row('b', 'baptism', 'one', 'two'), row('a', 'birth', 'one')]
  assert.deepEqual(openAt(['birth', 'baptism'], rows), new Set(['a', 'b']))
  assert.deepEqual(openAt(['birth'], rows), new Set(['a']))
  assert.deepEqual(openAt([], rows), new Set())
})
void test('a death record that only hints at the birth is told at the death', () => {
  const birth = { ...row('a', 'birth'), citation_readings: [{ fits: 'partly', readings: reading('one') }] }
  assert.deepEqual(openAt(['birth', 'death'], [birth, row('b', 'death', 'one')]), new Set(['b']))
})
void test('people nearby come in one order, and two houses are named together', () => {
  const details = [
    { kind: 'house', words: '3' },
    { kind: 'house', words: '14' },
    { kind: 'godparents', words: 'Олена Зразкова і Петро, син Івана' },
    { kind: 'unknown', words: 'x' },
  ]
  assert.deepEqual(aroundOf(details), [
    { name: 'Хрещені', words: 'Олена Зразкова і Петро, син Івана' },
    { name: 'Хати', words: '3, 14', houses: ['3', '14'] },
  ])
  assert.deepEqual(aroundOf([]), [])
})
void test('it is told who read the record, and doubts only where there are some', () => {
  assert.equal(readBy({ languages: ['uk'], translation: 'Олена' }), 'Прочитав ШІ.')
  assert.match(readBy({ languages: ['la', 'uk'], translation: 'Олена [?]' }), /переклав ШІ. Слова зі знаком питання/)
})
void test('a record that does not bear the event out says so', () => {
  assert.match(doubt('no') ?? '', /не підтверджує/)
  assert.match(doubt('unsure') ?? '', /Не певно/)
  assert.equal(doubt('partly'), undefined)
  assert.equal(inTongues(['la', 'uk']), 'латиною і українською')
})
