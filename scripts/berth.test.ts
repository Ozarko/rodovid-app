import assert from 'node:assert/strict'
import test from 'node:test'
import { berth } from '../src/features/family-ui/berth.ts'

const long = { margin: 336, page: 10399, tall: 1516 }
await test('the canvas keeps the screen in its middle and stays on the page', () => {
  assert.equal(berth(0, long), 0)
  assert.equal(berth(1500, long), 1160)
  for (let scroll = 0; scroll <= long.page - 844; scroll += 7) {
    const top = berth(scroll, long)
    assert.ok(top <= scroll && top % 8 === 0 && top + long.tall <= long.page)
    assert.ok(top + long.tall >= scroll + 844 - 8)
  }
})
await test('a page shorter than the canvas is carried whole', () => {
  assert.equal(berth(200, { margin: 336, page: 1100, tall: 1100 }), 0)
})
