import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseGedcom } from './parser.ts'
import { projectGedcom } from './project.ts'
import { planGedcomUpdate } from './update-plan.ts'

const fixture = [
  '0 HEAD', '0 @I1@ INDI', '1 NAME Example /One/', '1 SEX F',
  '1 BIRT', '2 DATE 1900', '1 OBJE', '2 FILE first.jpg',
  '0 @I2@ INDI', '1 NAME Example /Two/', '0 @F1@ FAM', '1 CHIL @I1@',
  '0 TRLR',
].join('\n')

function source(text = fixture, id = 'base') {
  return projectGedcom(parseGedcom(text), id)
}

void test('ignores import provenance and line numbers; archives exact candidate snapshot', () => {
  const base = source()
  const candidate = source(fixture.replace('0 HEAD', '0 HEAD\n1 NOTE Synthetic'), 'next')
  const plan = planGedcomUpdate(base, base, candidate)
  assert.equal(plan.counts.people.unchanged, 2)
  assert.equal(plan.counts.events.unchanged, 1)
  assert.equal(plan.counts.media_references.unchanged, 1)
  assert.deepEqual(plan.snapshot, candidate.gedcom_records)
  assert.notEqual(plan.snapshot, candidate.gedcom_records)
  assert.deepEqual(plan.issues, [])
})

void test('proposes independent field changes without replacing manual values', () => {
  const base = source()
  const live = structuredClone(base)
  const person = live.people[0]
  assert.ok(person)
  person.notes = 'manual note'
  const candidate = source(fixture.replace('Example /One/', 'Corrected /One/'), 'next')
  const result = planGedcomUpdate(base, live, candidate).tables.people[0]
  assert.equal(result?.status, 'edit')
  assert.deepEqual(result.safeChanges, [{ field: 'display_name', before: 'Example One', after: 'Corrected One' }])
  assert.equal(person.notes, 'manual note')
})

void test('flags conflicting field changes and manual deletions; never deletes a missing row', () => {
  const base = source()
  const live = structuredClone(base)
  const person = live.people[0]
  assert.ok(person)
  person.display_name = 'Manual name'
  live.people.pop()
  const candidate = source(fixture.replace('Example /One/', 'Incoming /One/'), 'next')
  const plan = planGedcomUpdate(base, live, candidate)
  assert.equal(plan.tables.people[0]?.action, 'review')
  assert.equal(plan.tables.people[0].conflicts[0]?.field, 'display_name')
  assert.ok(plan.tables.people[1]?.reasons.includes('live-row-missing'))
  const removed = source(fixture.replace('0 @I2@ INDI\n1 NAME Example /Two/\n', ''), 'later')
  const removal = planGedcomUpdate(base, base, removed).tables.people[1]
  assert.equal(removal?.status, 'missing')
  assert.equal(removal.action, 'review')
})

void test('flags path-derived ID shifts and attachment replacements, preserves existing object path', () => {
  const base = source()
  const live = structuredClone(base)
  const attachment = live.media_references[0]
  assert.ok(attachment)
  attachment.object_path = 'private/fixture.jpg'
  const shifted = source(fixture.replace('1 BIRT', '1 DEAT\n2 DATE 1950\n1 BIRT'), 'next')
  const plan = planGedcomUpdate(base, live, shifted)
  assert.ok(plan.tables.events.some((row) => row.reasons.includes('derived-id-ambiguous')))
  assert.ok(plan.tables.media_references.some((row) => row.reasons.includes('derived-id-ambiguous')))
  const renamed = source(fixture.replace('first.jpg', 'second.jpg'), 'next')
  const media = planGedcomUpdate(base, live, renamed).tables.media_references[0]
  assert.equal(media?.action, 'review')
  assert.ok(media.reasons.includes('linked-media-file-changed'))
  const unchanged = planGedcomUpdate(base, live, source(fixture, 'next')).tables.media_references[0]
  assert.equal(unchanged?.action, 'keep')
})

void test('blocks membership slot collisions and reports duplicate IDs', () => {
  const base = source()
  const candidate = source(fixture.replace('1 CHIL @I1@', '1 CHIL @I2@\n1 CHIL @I1@'), 'next')
  const plan = planGedcomUpdate(base, base, candidate)
  assert.ok(plan.tables.family_members.some((row) => row.reasons.includes('membership-position-occupied')))
  const duplicate = structuredClone(candidate)
  const person = duplicate.people[0]
  assert.ok(person)
  duplicate.people.push(person)
  assert.ok(planGedcomUpdate(base, base, duplicate).issues.some((issue) => issue.reason === 'duplicate-key'))
})

void test('reports record-type changes and keeps unrelated manual-only rows', () => {
  const base = source()
  const live = structuredClone(base)
  live.people.push({ id: 'manual', import_id: 'x', record_ordinal: 999, display_name: 'Synthetic manual', sex: null, notes: null })
  const candidate = source(fixture.replace('0 @I2@ INDI\n1 NAME Example /Two/', '0 @I2@ SOUR\n1 TITL Synthetic'), 'next')
  const plan = planGedcomUpdate(base, live, candidate)
  assert.equal(plan.tables.people.find((row) => row.key === 'manual')?.status, 'manual-only')
  assert.ok(plan.issues.some((issue) => issue.reason === 'record-type-changed'))
})
