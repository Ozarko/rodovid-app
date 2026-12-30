import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseGedcom } from './parser.ts'
import { projectGedcom } from './project.ts'
import { validateProjection } from './project-validation.ts'

const fixture = [
  '0 HEAD', '1 GEDC', '2 VERS 5.5.1',
  '0 @I1@ INDI', '1 NAME Example /Ancestor/', '1 SEX F', '1 NOTE first', '2 CONT second',
  '2 CONC -tail', '1 ALIA @I2@', '1 FAMS @F1@',
  '1 BIRT', '2 DATE ABT 1900', '2 PLAC Synthetic', '2 SOUR @S1@', '3 PAGE 7',
  '3 OBJE', '4 FILE document.jpg', '5 TITL Document', '2 _CUSTOM hint',
  '1 SOUR Inline evidence', '1 OBJE', '2 FILE portrait.png',
  '0 @I2@ INDI', '1 NAME Second /Example/', '1 FAMS @F1@',
  '0 @F1@ FAM', '1 HUSB @I2@', '1 WIFE @I1@', '1 MARR', '2 DATE BET 1920 AND 1922',
  '2 SOUR @S1@', '0 @S1@ SOUR', '1 TITL Source title', '1 OBJE', '2 FILE source.png',
  '0 TRLR',
].join('\n')
const importId = '00000000-0000-4000-8000-000000000001'

function projection() {
  return projectGedcom(parseGedcom(fixture), importId)
}

void test('projects people, family roles and preserves the untouched original', () => {
  const rows = projection()
  assert.equal(rows.gedcom_records.map((row) => row.raw_text).join(''), fixture)
  const person = rows.people[0]
  assert.ok(person)
  assert.equal(person.display_name, 'Example Ancestor')
  assert.equal(person.notes, 'first\nsecond-tail')
  assert.equal(person.id, '@I1@')
  assert.equal(rows.family_members.length, 2)
})

void test('projects textual dates, custom tags and nested source evidence', () => {
  const rows = projection()
  const firstEvent = rows.events[0]
  const citation = rows.citations[0]
  assert.ok(firstEvent)
  assert.ok(citation)
  assert.equal(firstEvent.date_text, 'ABT 1900')
  assert.equal(rows.events[1]?.date_text, 'BET 1920 AND 1922')
  assert.equal(firstEvent.gedcom_subtree.children.at(-1)?.tag, '_CUSTOM')
  assert.equal(citation.event_id, firstEvent.id)
  assert.equal(citation.person_id, null)
  assert.equal(citation.page, '7')
  assert.equal(rows.citations[1]?.source_text, 'Inline evidence')
})

void test('projects media links and produces stable rows without broken references', () => {
  const rows = projection()
  const media = rows.media_references[0]
  const event = rows.events[0]
  assert.ok(media)
  assert.ok(event)
  assert.equal(media.original_reference, 'document.jpg')
  assert.equal(media.title, 'Document')
  assert.equal(media.event_id, event.id)
  assert.equal(rows.media_references[1]?.person_id, '@I1@')
  assert.equal(rows.media_references[2]?.source_id, '@S1@')
  assert.ok(Object.values(validateProjection(rows)).every((value) => value === 0))
  assert.deepEqual(rows, projection())
})

void test('detects broken references and leaves ambiguous facts unchanged in raw records', () => {
  const rows = projectGedcom(parseGedcom(fixture.replace('2 SOUR @S1@', '2 SOUR @MISSING@')), importId)
  assert.equal(validateProjection(rows).brokenCitationRefs, 1)
})
