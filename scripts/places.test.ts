import assert from 'node:assert/strict'
import { test } from 'node:test'
import { atlas } from '../src/features/family-ui/places.ts'

void test('every visit to the tree is found again where it was left', () => {
  const places = atlas<number>()
  places.keep('reader', 'first', { id: 'a', camera: 1 })
  places.keep('reader', 'second', { id: 'b', camera: 2 })
  assert.deepEqual(places.find('reader', 'first', 'b'), { id: 'a', camera: 1 })
  assert.deepEqual(places.last('reader'), { id: 'b', camera: 2 })
})
void test('a new visit continues only from the same person', () => {
  const places = atlas<number>()
  places.keep('reader', 'first', { id: 'a', camera: 1 })
  assert.equal(places.find('reader', 'new', 'a')?.camera, 1)
  assert.equal(places.find('reader', 'new', 'b'), undefined)
  assert.equal(places.find('reader', 'new', undefined), undefined)
})
void test('another reader does not see where the first one stood', () => {
  const places = atlas<number>()
  places.keep('reader', 'first', { id: 'a', camera: 1 })
  assert.equal(places.find('other', 'first', 'a'), undefined)
  assert.equal(places.last('other'), undefined)
})
