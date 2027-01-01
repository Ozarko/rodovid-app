import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hasPassed, livesOf, type Life } from '../src/features/family-ui/life.ts'
import { toldIn } from '../src/features/family-ui/told.ts'

const head = 'ЗІ СЛІВ РОДИНИ, документа немає'

void test('what the family tells parts from the research, and every word of it stays', () => {
  const told = toldIn([
    'Рік із метрики.',
    `${head}: працював ковалем (розповіла тітка).`,
    `${head}, дослівно: «Був коваль» (01.01.2000); «Не знаємо» (02.01.2000; запитання: де він жив). Розповіла тітка.`,
    'Ще один рядок.',
  ].join('\n'))
  assert.deepEqual(told, {
    text: 'Рік із метрики.\nЩе один рядок.',
    tales: ['Працював ковалем (розповіла тітка).'],
    talks: [{
      sayings: [{ words: 'Був коваль', when: '01.01.2000' }, { words: 'Не знаємо', when: '02.01.2000; запитання: де він жив' }],
      by: 'Розповіла тітка.',
    }],
  })
})
void test('a line written otherwise stays where it was', () => {
  const odd = `${head}, дослівно: без лапок`
  assert.deepEqual(toldIn(odd), { text: odd, tales: [], talks: [] })
  assert.deepEqual(toldIn(''), { text: '', tales: [], talks: [] })
})
void test('nobody is taken for living who was born too long ago, nor are their forebears', () => {
  const today = new Date(2027, 0, 1)
  const born = (person_id: string, date_text: string) => ({ person_id, kind: 'BIRT', date_text })
  const lives = livesOf([born('old', 'ABT 1869'), born('after', 'AFT 1910'), born('young', '1950'), born('grandchild', '1940')], [], undefined, today)
  const children: Record<string, string[]> = { forebear: ['parent'], parent: ['grandchild'], grandchild: ['parent'] }
  const passed = (id: string) => hasPassed(id, (one) => children[one] ?? [], (one): Life | undefined => lives.get(one), today)
  assert.deepEqual(['old', 'after', 'young', 'forebear', 'parent', 'nobody'].map(passed), [true, false, false, true, false, false])
})
