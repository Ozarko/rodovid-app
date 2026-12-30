import assert from 'node:assert/strict'
import { test } from 'node:test'
import { emptyProjection, hasBlockers, projectCandidate, reconstructBaseline, countReviewRows } from './research-model.ts'
import { planGedcomUpdate } from '../../domain/gedcom/update-plan.ts'

const importId = '00000000-0000-4000-8000-000000000001'
const original = '\uFEFF0 HEAD\r\n0 @I1@ INDI\r\n1 NAME Test /Example/\r\n0 TRLR\r\n'
const bytes = (text: string) => new TextEncoder().encode(text).buffer

void test('preserves exact UTF-8 including BOM and CRLF and reconstructs the accepted baseline', () => {
  const candidate = projectCandidate(bytes(original), 'synthetic.ged', importId, '0'.repeat(64))
  assert.equal(candidate.projection.gedcom_records.map((record) => record.raw_text).join(''), original)
  assert.deepEqual(candidate.issues, [])
  assert.deepEqual(reconstructBaseline(candidate.projection, importId), candidate.projection)
  const plan = planGedcomUpdate(emptyProjection(), emptyProjection(), candidate.projection)
  assert.equal(plan.counts.people.add, 1)
  assert.equal(hasBlockers(plan), false)
  assert.equal(countReviewRows(plan.tables), 0)
})

void test('does not accept mismatched baseline or malformed source', () => {
  const candidate = projectCandidate(bytes(original), 'synthetic.ged', importId, '0'.repeat(64))
  assert.throws(() => reconstructBaseline({ ...candidate.projection, people: [] }, importId), /mismatch/)
  assert.throws(() => projectCandidate(bytes('0 HEAD\n0 INDI\n0 TRLR'), 'test.ged', importId, '0'.repeat(64)), /identities/)
  assert.throws(() => projectCandidate(new Uint8Array([0xff]).buffer, 'test.ged', importId, '0'.repeat(64)))
})

void test('detects issues and unresolved review rows', () => {
  const broken = projectCandidate(bytes(original.replace('0 TRLR', '1 FAMS @F1@\r\n0 TRLR')), 'synthetic.ged', importId, '0'.repeat(64))
  const base = projectCandidate(bytes(original), 'synthetic.ged', importId, '0'.repeat(64)).projection
  const plan = planGedcomUpdate(base, base, emptyProjection())
  assert.equal(hasBlockers(plan), true)
  assert.equal(countReviewRows(plan.tables), 1)
  assert.ok(broken.issues.some((issue) => issue.reason.startsWith('pointerIssues')))
})

