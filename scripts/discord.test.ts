import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ageAtDeath, agesAtWedding } from '../src/features/family-ui/claims.ts'
import { differencesOf, toldOf, type Cited, type Subject } from '../src/features/family-ui/discord.ts'

const wedding = '12 лютого 1870, хата 5. Семен Верес, 24 роки, син Марка; Соломія Терен, 20 років, дочка Лева. Свідки Данило Сова.'
const event = (id: string, kind: string, date_text: string | null, family_id: string | null = null) => ({ id, kind, date_text, family_id })
const cited = (event_id: string, translation: string, fits = 'yes'): Cited => ({
  event_id,
  citation_readings: [{ fits, readings: { id: `read ${event_id}`, translation } }],
})
const subject = (over: Partial<Subject>): Subject => ({
  name: 'Симеон Верес',
  events: [],
  rows: [],
  partner: () => 'Соломія Терен',
  ...over,
})
const sentence = (one: Subject) =>
  differencesOf(one).map((found) => {
    const { record, claim, other, expected } = toldOf(found)
    return ['У', record, claim, other, expected].filter(Boolean).join(' ').replace(/\u00a0/g, ' ')
  })

void test('the ages of a couple follow the names, however they are spelled', () => {
  assert.deepEqual(agesAtWedding(wedding, ['Симеон Верес', 'Соломія Терен']), [24, 20])
  assert.deepEqual(agesAtWedding(wedding, ['Соломія Терен', 'Симеон Верес']), [20, 24])
  assert.deepEqual(agesAtWedding('Марко Гай і Дарина Сад. 29 і 22 роки, католики.', ['Марко Гай', 'Дарина Сад']), [29, 22])
})
void test('a record with doubtful, missing or foreign ages says nothing', () => {
  const couple: [string, string] = ['Марко Гай', 'Дарина Сад']
  assert.equal(agesAtWedding('Марко Гай, 24 [?] роки, і Дарина Сад, 20 років.', couple), undefined)
  assert.equal(agesAtWedding('Марко Гай, близько 24 років, і Дарина Сад, 20 років.', couple), undefined)
  assert.equal(agesAtWedding('Марко Гай і Дарина Сад, 20 років.', couple), undefined)
  assert.equal(agesAtWedding('Марко Гай, 24 роки, і Ольга Сад, 20 років.', couple), undefined)
  // Two weddings on one page.
  assert.equal(agesAtWedding('Лев Клен і Віра Липа, обоє 22 роки. Марко Гай і Дарина Сад. 24 і 20 років.', couple), undefined)
})
void test('the age at death is taken only from a record of that death', () => {
  assert.equal(ageAtDeath('Соломія Терен померла 3 травня 1890, 64 роки.', 'Соломія Терен'), 64)
  assert.equal(ageAtDeath('Дитина Соломія померла 3 травня 1890, 3,5 роки.', 'Соломія Терен'), 3.5)
  assert.equal(ageAtDeath('Шлюб Марка, 30 років, вдівця по померлій Соломії.', 'Соломія Терен'), undefined)
  assert.equal(ageAtDeath('Соломія Терен померла 3 травня 1890, 10 днів.', 'Соломія Терен'), undefined)
})
void test('an age three years away from the birth is told, and a year or two is a habit', () => {
  const married = (born: string) =>
    subject({
      events: [event('b', 'BIRT', born), event('m', 'MARR', '12 FEB 1870', 'f')],
      rows: [cited('m', wedding)],
    })
  assert.deepEqual(sentence(married('3 JAN 1843')), ['У записі про шлюб 24 роки, за датою народження виходить 27.'])
  assert.deepEqual(sentence(married('3 JAN 1844')), [])
  assert.deepEqual(sentence(married('3 JAN 1846')), [])
  assert.deepEqual(sentence(married('ABT 1836')), ['У записі про шлюб 24 роки, за приблизною датою народження виходить близько 34.'])
  // "About" gives a year of its own on either side.
  assert.deepEqual(sentence(married('ABT 1842')), [])
  assert.deepEqual(sentence(married('BEF 1830')), [])
  assert.deepEqual(sentence(married('BET 1836 AND 1838')), ['У записі про шлюб 24 роки, за датою народження виходить від 31 до 34.'])
})
void test('a record that is doubted, or is about another day, is left alone', () => {
  const events = [event('b', 'BIRT', '3 JAN 1830'), event('m', 'MARR', '12 FEB 1870', 'f')]
  assert.deepEqual(differencesOf(subject({ events, rows: [cited('m', wedding, 'unsure')] })), [])
  const later = [event('b', 'BIRT', '3 JAN 1830'), event('m', 'MARR', '20 MAY 1865', 'f')]
  assert.deepEqual(differencesOf(subject({ events: later, rows: [cited('m', wedding)] })), [])
})
void test('two records apart are told once, at the later one', () => {
  const grave = (years: string) =>
    subject({
      events: [event('m', 'MARR', '12 FEB 1870', 'f'), event('d', 'DEAT', '5 MAR 1900'), event('g', 'BURI', '7 MAR 1900')],
      rows: [cited('m', wedding), cited('d', `Семен Верес помер 5, похований 7 березня 1900, вік ${years}.`)],
    })
  assert.deepEqual(sentence(grave('58 років')), ['У записі про смерть 58 років, за віком у записі про шлюб 1870 року виходить 54 або 55.'])
  assert.deepEqual(sentence(grave('56 років')), [])
  // Sixty is a round word for anybody close to it, and so it needs more.
  assert.deepEqual(sentence(grave('60 років')), ['У записі про смерть 60 років, за віком у записі про шлюб 1870 року виходить 54 або 55.'])
  assert.deepEqual(sentence(grave('50 років')), [])
})
