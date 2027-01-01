import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { contactFrom, contactKinds, hrefOf, wordOf } from '../src/features/family-ui/contact.ts'
import { ledger } from '../src/features/family-ui/ledger.ts'
import { paperInWords, papersAmong, sorted } from '../src/features/family-ui/papers.ts'
import { proposalOf, rowsOf, type Names } from '../src/features/family-ui/proposal.ts'

const names: Names = { person: (id) => id, event: (id) => id, family: (id) => id }

void test('contacts are understood the way people write them', () => {
  for (const [kind, words, value] of [
    ['phone', '010 000 00 00', '+380100000000'],
    ['viber', '+380 (00) 000-00-00', '+380000000000'],
    ['whatsapp', '00 1 000 000 0000', '+10000000000'],
    ['email', ' vyhadka@example.invalid ', 'vyhadka@example.invalid'],
    ['telegram', '@vyhadka', 'vyhadka'],
    ['telegram', 'https://t.me/vyhadka', 'vyhadka'],
    ['telegram', '010 000 00 00', '+380100000000'],
    ['instagram', 'instagram.com/vyhadka.one/?x=1', 'vyhadka.one'],
    ['facebook', 'vyhadka.one', 'https://www.facebook.com/vyhadka.one'],
    ['facebook', 'https://m.facebook.com/vyhadka/?ref=x', 'https://www.facebook.com/vyhadka'],
    ['facebook', 'facebook.com/profile.php?id=1&x=2', 'https://www.facebook.com/profile.php?id=1'],
    ['link', 'example.org/vyhadka', 'https://example.org/vyhadka'],
  ] as const)
    assert.equal(contactFrom(kind, words), value, `${kind} ${words}`)
})
void test('nothing else passes for a contact', () => {
  const bad = ['', 'а б', 'javascript:alert(1)', 'data:text/html,x', 'https://me:secret@example.org/1']
  for (const kind of contactKinds) for (const words of bad) assert.equal(contactFrom(kind, words), undefined, `${kind} ${words}`)
  for (const [kind, words] of [
    ['phone', '123'],
    ['phone', '+10000000000;ext=1'],
    ['email', 'x@example.invalid?cc=y'],
    ['facebook', 'https://example.org/vyhadka'],
    ['telegram', 'https://example.org/vyhadka'],
    ['link', 'http://example.org/1'],
  ] as const)
    assert.equal(contactFrom(kind, words), undefined, `${kind} ${words}`)
  assert.equal(hrefOf({ kind: 'link', value: 'javascript:alert(1)' }), undefined)
  assert.equal(hrefOf({ kind: 'viber', value: '+10000000000' }), 'viber://chat?number=%2B10000000000')
  assert.equal(wordOf({ kind: 'link', value: 'https://www.example.org/1' }), 'example.org')
})
void test('whoever decides sees that the person is alive and what the document is', () => {
  const told = { person: {}, document: { path: 'x/full.webp', description: 'Вигаданий диплом', paper: 'diploma' } }
  assert.deepEqual(rowsOf(proposalOf('edit', told), names), [
    { what: 'Документ живої людини', was: '', to: 'Диплом' },
    { what: 'Документ', was: '', to: 'Вигаданий диплом' },
  ])
  const to = { kind: 'document', paper: 'award', description: 'x', date_text: '2015', events: [], people: [] }
  assert.deepEqual(rowsOf(proposalOf('photo', { id: '1', path: 'x', was: null, to }), names)[0], {
    ...{ what: 'Документ живої людини', was: '', to: 'Грамота чи нагорода' },
  })
  assert.deepEqual(sorted({ a: 1 }, ''), { a: 1 })
  assert.deepEqual(sorted({ a: 1 }, 'award'), { a: 1, paper: 'award' })
})
void test('every kind of the database has a word, and no other is offered', () => {
  const sql = readFileSync('supabase/migrations/20270101140000_papers_of_the_living.sql', 'utf8')
  const list = /paper_kinds\(kind, position\) values([^;]+);/.exec(sql)?.[1] ?? ''
  const kinds = [...list.matchAll(/'([a-z]+)'/g)].map(([, kind = '']) => kind)
  assert.ok(kinds.length > 0)
  assert.equal(papersAmong(kinds).length, kinds.length)
  assert.deepEqual(papersAmong(['passport']), [])
  assert.equal(paperInWords('passport'), 'невідомий вид')
})
void test('a contact waits with its value, and the history and the table go without it', () => {
  const to = { kind: 'telegram', value: 'vyhadka' }
  assert.deepEqual(rowsOf(proposalOf('contact', { to }), names), [{ what: 'Контакт (новий)', was: '', to: 'Telegram: vyhadka' }])
  assert.match(rowsOf(proposalOf('contact', { to: { kind: 'telegram' } }), names)[0]?.to ?? '', /не зберігається/)
  const request = {
    ...{ id: '1', kind: 'contact', person_id: 'p', requested_by: null, created_at: '', status: 'pending' },
    ...{ proposed_changes: { to }, review_note: null },
  }
  const say = () => ''
  const table = ledger([request], { name: say, years: say, author: say, mentions: [], names, pathOf: () => undefined })
  assert.doesNotMatch(table, /vyhadka|contact/)
})
