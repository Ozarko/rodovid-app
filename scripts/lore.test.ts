import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Graph, Node } from '../src/features/family-ui/graph.ts'
import { loreIn, tellerOf } from '../src/features/family-ui/lore.ts'

const person = (id: string, display_name: string, sex: 'F' | 'M', partners: string[] = []) =>
  [id, { id, display_name, sex, partners: new Set(partners) } as unknown as Node] as const

void test('a note in three parts is read part by part, and every line of it stays', () => {
  const lore = loreIn(
    [
      'Вступ.',
      'Життя',
      'Народився в селі.',
      '',
      'Спогади родини',
      'Зі слів Ганни Зразко, 1 січня 2027',
      '«Він казав: «Не йди»»',
      'Про діда.',
      'Зі слів Петра Зразка',
      '«Був коваль».',
      'Дослідження:',
      'Фонд 1, опис 2.',
    ].join('\n'),
  )
  assert.deepEqual(lore, {
    life: ['Вступ.', 'Народився в селі.'],
    memories: [
      {
        head: 'Зі слів Ганни Зразко, 1 січня 2027',
        lines: [
          { words: 'Він казав: «Не йди»', quoted: true },
          { words: 'Про діда.', quoted: false },
        ],
      },
      { head: 'Зі слів Петра Зразка', lines: [{ words: 'Був коваль', quoted: true }] },
    ],
    research: ['Фонд 1, опис 2.'],
  })
})
void test('a note without the headings is left alone', () => {
  assert.equal(loreIn('Життя було важке.\nДослідження триває.'), undefined)
  assert.equal(loreIn(''), undefined)
})
void test('two quotations on one line are not taken for one', () => {
  const lore = loreIn('Спогади родини\n«Раз» і «два»')
  assert.deepEqual(lore?.memories, [{ head: '', lines: [{ words: '«Раз» і «два»', quoted: false }] }])
})
void test('the teller is found by the name in the genitive, a wife by the name of her husband too', () => {
  const graph: Graph = new Map([
    person('wife', 'Ганна Інша', 'F', ['husband']),
    person('husband', 'Петро Зразко', 'M', ['wife']),
    person('far', 'Ганна Далека', 'F'),
    person('twin1', 'Іван Двійник', 'M'),
    person('twin2', 'Іван Двійник', 'M'),
    person('sky', 'Олександра Зразківська', 'F'),
    person('man', 'Олександр Зразківський', 'M'),
  ])
  assert.deepEqual(tellerOf(graph, 'Зі слів Ганни Зразко, 1 січня 2027'), { id: 'wife', name: 'Ганни Зразко' })
  assert.equal(tellerOf(graph, 'Зі слів Петра Зразка')?.id, 'husband')
  assert.equal(tellerOf(graph, 'Зі слів Олександри Зразківської')?.id, 'sky')
  assert.equal(tellerOf(graph, 'Зі слів Олександра Зразківського')?.id, 'man')
  assert.equal(tellerOf(graph, 'Зі слів Івана Двійника'), undefined)
  assert.equal(tellerOf(graph, 'Зі слів родини'), undefined)
})
