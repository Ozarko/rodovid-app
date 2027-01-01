import assert from 'node:assert/strict'
import test from 'node:test'
import { arrival } from '../src/features/auth/arrival.ts'

const shelf = new Map<string, string>()
Object.assign(globalThis, {
  window: {},
  localStorage: {
    getItem: (key: string) => shelf.get(key) ?? null,
    setItem: (key: string, value: string) => shelf.set(key, value),
    removeItem: (key: string) => shelf.delete(key),
  },
})

void test('whoever came by an invitation owes a password until it is saved', () => {
  arrival.begin()
  arrival.owe('guest')
  // The page is opened again: only what is on the shelf is left.
  assert.equal(arrival.fresh(), false)
  assert.ok(arrival.owes('guest'))
  assert.equal(arrival.welcome({ person: 'Вигадана Людина' }), 'Вигадана Людина')
  arrival.done()
  assert.ok(!arrival.owes('guest'))
  assert.equal(arrival.welcome({ person: 'Вигадана Людина' }), undefined)
})
void test('a forgotten password is owed as well, without a welcome', () => {
  arrival.owe('reader')
  assert.ok(arrival.owes('reader'))
  assert.equal(arrival.welcome({ person: 'Вигадана Людина' }), undefined)
  arrival.done()
})
void test('nobody else in the same browser is asked, and a spoiled note asks nobody', () => {
  arrival.owe('reader')
  assert.ok(!arrival.owes('another'))
  assert.ok(!arrival.owes(undefined))
  shelf.set('rodovid-password-owed', '{')
  assert.ok(!arrival.owes('reader'))
  arrival.done()
})
void test('no address and no link is kept', () => {
  arrival.owe('reader')
  assert.deepEqual([...shelf.values()], ['{"user":"reader","invited":false}'])
  arrival.done()
})
