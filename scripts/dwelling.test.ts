import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dateOf, doorsOf, dwellingOf, ownOf, villageOf, type Happened, type Line } from '../src/features/family-ui/dwelling.ts'
import { graphOf } from '../src/features/family-ui/graph.ts'

const person = (id: string) => ({ id, display_name: id })
const graph = graphOf(
  ['father', 'mother', 'child', 'twin'].map(person),
  [
    { family_id: 'f', person_id: 'mother', role: 'wife' },
    { family_id: 'f', person_id: 'father', role: 'husband' },
    { family_id: 'f', person_id: 'child', role: 'child' },
    { family_id: 'f', person_id: 'twin', role: 'child' },
  ],
)
const here = 'Україна, с.Зразківці'
const there = 'Україна, с.Вигадове'
const villages = ['с. Зразківці', 'с. Вигадове']
const event = (kind: string, date_text: string, owner: string, place: string | null = here): Happened => ({
  ...{ id: `${kind} ${owner}`, kind, date_text, place },
  ...(owner === 'f' ? { person_id: null, family_id: owner } : { person_id: owner, family_id: null }),
})
const record = (translation: string, ...houses: string[]) => ({
  ...{ id: translation, translation },
  reading_details: houses.map((words) => ({ kind: 'house', words })),
})
type Words = ReturnType<typeof record>
const line = (readings: Words, events: Happened | null, fits = 'yes'): Line => ({
  ...{ id: `${readings.id} ${events?.id ?? ''}`, person_id: events ? null : 'mother', family_id: null, events },
  citation_readings: [{ fits, readings }],
})
const ask = (lines: Line[], village = 'с. Зразківці', number = '7') => dwellingOf(graph, lines, { village, number, villages })
const told = (deeds: { key: string }[]) => deeds.map(({ key }) => key)

void test('a village is known without its parish, and a country or a region keeps it apart', () => {
  assert.equal(villageOf(here), 'с. Зразківці')
  assert.equal(villageOf('Україна, парафія Святого Прикладу, с.Зразківці'), 'с. Зразківці')
  assert.equal(villageOf('Польща, с.Зразківці'), 'Польща, с. Зразківці')
  assert.equal(villageOf('Україна'), undefined)
  assert.equal(villageOf(null), undefined)
})
void test('a record is about the event whose day it tells, not about every event it is cited at', () => {
  const birth = event('BIRT', '3 MAY 1890', 'mother')
  const wedding = event('MARR', '6 NOV 1913', 'f')
  const words = 'Олена, народжена 3 травня 1890, вінчалася 6 листопада 1913.'
  assert.deepEqual(ownOf(words, [{ fits: 'partly', event: birth }, { fits: 'yes', event: wedding }]), [wedding])
  assert.deepEqual(ownOf('Шлюб 6.11.1913, хата 7.', [{ fits: 'yes', event: wedding }]), [wedding])
  assert.deepEqual(ownOf('Шлюб 6.11.1913, хата 7.', [{ fits: 'yes', event: event('BIRT', 'ABT 1890', 'mother') }]), [])
  assert.deepEqual(ownOf('Шлюб 6.11.1913, хата 7.', [{ fits: 'no', event: wedding }]), [])
  assert.deepEqual(ownOf('Іван, хата 7.', [{ fits: 'yes', event: birth }]), [birth])
})
void test('birth and baptism are one event, and events follow the years', () => {
  const baptism = record('Іван, народжений 1, хрещений 2 травня 1890, хата 7.', '7')
  const death = record('Помер 4 червня 1880, хата 7.', '7')
  const { sure, unsure } = ask([
    line(baptism, event('CHR', '2 MAY 1890', 'child')),
    line(baptism, event('BIRT', '1 MAY 1890', 'child')),
    line(death, event('DEAT', '4 JUN 1880', 'father')),
  ])
  assert.deepEqual(told(sure), ['death father', 'birth child'])
  assert.equal(sure[1]?.event?.kind, 'BIRT')
  assert.equal(sure[1].lines.length, 2)
  assert.deepEqual(unsure, [])
})
void test('the same number in another village is another house', () => {
  const lines = [
    line(record('Народжений 1 травня 1890, хата 7.', '7'), event('BIRT', '1 MAY 1890', 'child')),
    line(record('Народжений 1 травня 1895, хата 7.', '7'), event('BIRT', '1 MAY 1895', 'twin', there)),
  ]
  assert.deepEqual(told(ask(lines).sure), ['birth child'])
  assert.deepEqual(ask(lines).elsewhere, ['с. Вигадове'])
  assert.deepEqual(told(ask(lines, 'с. Вигадове').sure), ['birth twin'])
  assert.deepEqual(ask(lines, 'с. Зразківці', '8').sure, [])
})
void test('a wedding between two villages does not say where the house stood', () => {
  const both = 'Шлюб 6 листопада 1913, хата 7. Іван проживає у Вигадовому, Олена проживає у Зразківцях.'
  const one = 'Шлюб 6 листопада 1913, хати 7 і 9. Іван, син Петра з Вигадового, проживає у Зразківцях. Олена мешкає в Зразківцях.'
  const wedding = event('MARR', '6 NOV 1913', 'f')
  assert.deepEqual(told(ask([line(record(both, '7'), wedding)]).unsure), ['wedding f'])
  const { sure } = ask([line(record(one, '7', '9'), wedding)])
  assert.deepEqual(sure[0]?.people, ['father', 'mother'])
  assert.deepEqual(sure[0].others, ['9'])
})
void test('a record without a village is never given one', () => {
  const words = record('5 травня 1891, хата 7. Марія, дочка рільників із Зразківців.', '7')
  const silent = record('5 травня 1892, хата 7. Марія.', '7')
  const { sure, unsure } = ask([line(words, null), line(silent, null)])
  assert.deepEqual(sure, [])
  assert.deepEqual(unsure.map(({ date, people, event: own }) => ({ date, people, own })), [
    { date: '5 травня 1891', people: ['mother'], own: undefined },
  ])
})
void test('the house of the midwife is not the house of the family', () => {
  const words = record('Іван, хрещений 2 травня 1890. Повитуха Ганна Приклад з будинку №7.', '7')
  const { sure, unsure } = ask([line(words, event('CHR', '2 MAY 1890', 'child'))])
  assert.deepEqual([told(sure), told(unsure)], [[], ['birth child']])
})
void test('a number that is hard to read says so', () => {
  const at = (text: string) => ask([line(record(text, '7'), event('BIRT', '1 MAY 1890', 'child'))]).sure[0]?.blurred
  assert.equal(at('1 травня 1890, хата 7 [?].'), true)
  assert.equal(at('1 травня 1890, хата 7. Мати Олена [?].'), false)
  assert.equal(at('1 травня 1890, хата 17 [?], також 7.'), false)
})
void test('who was put away from the tree is not told of', () => {
  const gone = line(record('Народжений 1 травня 1890, хата 7.', '7'), event('BIRT', '1 MAY 1890', 'gone'))
  assert.deepEqual(ask([gone]), { sure: [], unsure: [], elsewhere: [] })
})
void test('a number leads to its page only where the village is known', () => {
  const wedding = event('MARR', '6 NOV 1913', 'f')
  const cited = (readings: Words, event_id: string | null) => ({ event_id, citation_readings: [{ fits: 'yes', readings }] })
  const known = record('Шлюб 6 листопада 1913, хата 7.', '7')
  const doors = doorsOf([wedding], [cited(known, wedding.id), cited(record('5 травня 1891, хата 7.', '7'), null), cited(record('1913'), wedding.id)])
  assert.deepEqual([...doors], [[known.id, 'с. Зразківці']])
})
void test('the date a record begins with is read only from its beginning', () => {
  assert.equal(dateOf('19.11.1848, хата 39.'), '19 NOV 1848')
  assert.equal(dateOf('Шлюб 5 серпня 1891 р.'), '5 AUG 1891')
  assert.equal(dateOf(`${'Довгий початок запису '.repeat(4)} 1891`), undefined)
})
