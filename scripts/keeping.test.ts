import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pages } from '../src/features/family-ui/graph.ts'
import { hour, keep, keepFor, linkTo, spare } from '../src/features/family-ui/keeping.ts'

const box = new Map<string, string>()
Object.defineProperty(globalThis, 'sessionStorage', {
  value: {
    getItem: (key: string) => box.get(key) ?? null,
    setItem: (key: string, value: string) => void box.set(key, value),
    removeItem: (key: string) => void box.delete(key),
  },
})
const reader = (id: string) => ({ user: { id } })
const links = new Map([['a.webp', 'https://example.invalid/a']])

void test('a link serves until it is about to end', () => {
  keepFor(reader('one'))
  keep('one', links, hour, 0)
  assert.equal(linkTo('a.webp', 0)?.link, 'https://example.invalid/a')
  assert.equal(linkTo('a.webp', hour - spare), undefined)
  assert.equal(linkTo('b.webp', 0), undefined)
})
void test('links of one reader are never given to another, nor left after leaving', () => {
  keepFor(reader('one'))
  keep('one', links, hour, 0)
  keepFor(reader('two'))
  assert.equal(linkTo('a.webp', 0), undefined)
  // The first reader's question is answered only now.
  keep('one', links, hour, 0)
  assert.equal(linkTo('a.webp', 0), undefined)
  keep('two', links, hour, 0)
  keepFor(null)
  assert.equal(linkTo('a.webp', 0), undefined)
  assert.equal(box.size, 0)
})
void test('links that arrive after leaving are not kept', () => {
  keepFor(null)
  keep('one', links, hour, 0)
  assert.equal(linkTo('a.webp', 0), undefined)
  assert.equal(box.size, 0)
})
void test('a list is read to its end without an empty question', async () => {
  for (const [size, asked] of [[0, 1], [3, 1], [499, 1], [500, 2], [1203, 3], [340, 2]] as const) {
    let calls = 0
    const rows = await pages((from, to) => {
      calls++
      return Promise.resolve({ data: Array.from({ length: Math.max(0, Math.min(size, to + 1) - from) }, (_, i) => from + i), error: null })
    })
    assert.deepEqual([rows.length, calls], [size, asked])
  }
})
