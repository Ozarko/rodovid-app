import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { isOutage, pauseOf, reasonOf, troubleOf, type Heard, type Trouble } from '../src/features/outage/trouble.ts'
import { listening, watch } from '../src/features/outage/watch.ts'
import { addressed, hintOf, words } from '../src/features/outage/words.ts'

const json = (told: object) => JSON.stringify(told)
const readOnly = 'cannot execute INSERT in a read-only transaction'
const cases: [string, Heard, Trouble | undefined][] = [
  ['an answer', { status: 200 }, undefined],
  ['nothing at all', {}, undefined],
  ['a question taken back', { thrown: new DOMException('The user aborted a request.', 'AbortError') }, undefined],
  ['a limit', { status: 402, said: json({ message: 'exceed_egress_quota' }) }, 'limit'],
  ['a limit without words', { status: 402 }, 'limit'],
  ['a paused project', { status: 540 }, 'asleep'],
  ['a write in read-only mode', { status: 405, said: json({ code: '25006', message: readOnly }) }, 'readonly'],
  ['a full disk', { status: 503, said: json({ code: '53100' }) }, 'readonly'],
  ['storage in read-only mode', { status: 500, said: json({ message: readOnly }) }, 'readonly'],
  ['a database that does not start', { status: 503, said: json({ code: 'PGRST002' }) }, 'silent'],
  ['a gateway that waited too long', { status: 544 }, 'silent'],
  ['a network in front that answers', { status: 522 }, 'silent'],
  ['an old session', { status: 401, said: json({ code: 'PGRST303', message: 'JWT expired' }) }, 'expired'],
  ['a session nobody knows', { status: 403, said: json({ error_code: 'session_not_found' }) }, 'expired'],
  ['something else on the server', { status: 500, said: 'oops' }, 'unknown'],
  ['a refusal', { status: 403, said: json({ code: '42501' }) }, 'unknown'],
  ['no answer in Chrome', { thrown: new TypeError('Failed to fetch') }, 'silent'],
  ['no answer in Firefox', { thrown: new TypeError('NetworkError when attempting to fetch resource.') }, 'silent'],
  ['no answer in Safari', { thrown: new TypeError('Load failed') }, 'silent'],
  ['no network', { thrown: new TypeError('Failed to fetch'), online: false }, 'offline'],
  ['a missing part in Chrome', { thrown: new TypeError('Failed to fetch dynamically imported module: /a.js') }, 'stale'],
  ['a missing part in Firefox', { thrown: new TypeError('error loading dynamically imported module: /a.js') }, 'stale'],
  ['a missing part in Safari', { thrown: new TypeError('Importing a module script failed.') }, 'stale'],
  ['missing styles', { thrown: new Error('Unable to preload CSS for /a.css') }, 'stale'],
  ['a missing part without the network', { thrown: new TypeError('Failed to fetch dynamically imported module'), online: false }, 'offline'],
  ['an error in the code', { thrown: new TypeError('x is not a function') }, 'unknown'],
]
for (const [what, heard, trouble] of cases)
  void test(`it is recognised: ${what}`, () => {
    assert.equal(troubleOf(heard), trouble)
  })
void test('the limit is named only when the answer names it', () => {
  assert.equal(reasonOf('exceed_egress_quota'), 'egress')
  assert.equal(reasonOf('exceeded_cached_egress_quota'), 'egress')
  assert.equal(reasonOf('exceed_storage_size_quota'), 'files')
  assert.equal(reasonOf('exceed_db_size_quota'), 'database')
  assert.equal(reasonOf('overdue_payment'), 'payment')
  assert.equal(reasonOf('something new'), undefined)
})
void test('the pauses grow and stop growing', () => {
  assert.deepEqual([0, 1, 2, 9, 99].map((n) => pauseOf('silent', n) / 1000), [5, 10, 20, 120, 120])
  assert.deepEqual([0, 1, 9].map((n) => pauseOf('limit', n) / 1000), [60, 120, 900])
})
void test('the one who keeps the archive is addressed only when known', () => {
  const hint = hintOf('limit', 'egress')
  assert.ok(hint)
  assert.match(addressed(hint, true), /^У Supabase перевищено межу трафіку/)
  assert.match(addressed(hint, false), /^Якщо ви ведете архів: у Supabase/)
  assert.equal(hintOf('offline'), undefined)
  for (const one of Object.values(words)) assert.doesNotMatch(Object.values(one).join(' '), /Supabase|http|\d{3}/)
})

const at = (path: string) => `https://archive.example.invalid${path}`
const ask = (path: string, answer: Response | Error, method = 'GET') =>
  listening(() => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)))(at(path), { method })
const rest = '/rest/v1/people?select=id'
const save = '/rest/v1/rpc/submit_family_change_request'
beforeEach(async () => {
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true })
  await ask(rest, new Response('[]'))
  await ask(save, new Response('1'), 'POST')
})
void test('the archive is out until records or sign-in answer again', async () => {
  await ask(rest, new Response('exceed_db_size_quota', { status: 402 }))
  assert.deepEqual([watch.now().outage, watch.now().reason], ['limit', 'database'])
  // Files may still be listed while everything else is closed.
  await ask('/storage/v1/object/list/family-archive', new Response('[]'), 'POST')
  assert.equal(watch.now().outage, 'limit')
  await ask(rest, new Response('{"code":"42501"}', { status: 401 }))
  assert.equal(watch.now().outage, undefined)
})
void test('one picture or one letter that fails closes nothing', async () => {
  await ask('/storage/v1/object/family-archive/a.webp', new Response('', { status: 503 }))
  await ask('/functions/v1/family-admin', new Response('{"error":"mail_not_ready"}', { status: 503 }), 'POST')
  await ask(rest, new Response('oops', { status: 500 }))
  await assert.rejects(ask('/storage/v1/object/family-archive/a.webp', new TypeError('Failed to fetch')))
  assert.equal(watch.now().outage, undefined)
})
void test('reading goes on while saving does not', async () => {
  const refused = () => new Response(json({ code: '25006', message: readOnly }), { status: 405 })
  await ask(save, refused(), 'POST')
  await ask(rest, new Response('[]'))
  assert.equal(watch.now().outage, undefined)
  assert.ok(watch.now().locked)
  await ask(save, new Response('1'), 'POST')
  assert.equal(watch.now().locked, undefined)
})
void test('only what somebody saves tells that saving is impossible', async () => {
  const refused = () => new Response(json({ code: '25006', message: readOnly }), { status: 405 })
  await ask('/rest/v1/rpc/note_usage', refused(), 'POST')
  assert.equal(watch.now().locked, undefined)
  await ask(save, refused(), 'POST')
  assert.ok(watch.now().locked)
  // The next form is refused for its own reason, and that reason must be heard.
  await ask('/rest/v1/rpc/another', new Response(json({ code: '23505' }), { status: 409 }), 'POST')
  assert.equal(watch.now().locked, undefined)
})
void test('a closed project signs nobody out', async () => {
  for (const status of [402, 540, 544]) {
    const answer = await ask('/auth/v1/token?grant_type=refresh_token', new Response('{}', { status }), 'POST')
    assert.equal(answer.status, 503)
  }
  // A real refusal reaches the client as it is.
  const refused = await ask('/auth/v1/token?grant_type=refresh_token', new Response('{}', { status: 400 }), 'POST')
  assert.equal(refused.status, 400)
  assert.equal((await ask(rest, new Response('no', { status: 402 }))).status, 402)
})
void test('no answer is heard and passed on', async () => {
  await assert.rejects(ask(rest, new TypeError('Failed to fetch')), /Failed to fetch/)
  assert.equal(watch.now().outage, 'silent')
  assert.ok(isOutage(watch.now().outage))
})
