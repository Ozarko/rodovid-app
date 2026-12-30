import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseGedcom, nodesWithTag } from './parser.ts'
import { validateGedcom } from './validate.ts'

const synthetic = '\uFEFF0 HEAD\r\n1 GEDC\r\n2 VERS 5.5.1\r\n0 @I1@ INDI\r\n1 NOTE first\r\n2 CONT second\r\n2 CONC last\r\n1 _UNKNOWN unusual\r\n2 _NESTED value\r\n1 FAMS @F1@\r\n1 SOUR @S1@\r\n0 @I2@ INDI\r\n1 FAMC @F1@\r\n0 @F1@ FAM\r\n1 HUSB @I1@\r\n1 CHIL @I2@\r\n0 @S1@ SOUR\r\n1 TITL Synthetic\r\n0 TRLR\r\n'

void test('preserves exact raw text, arbitrary tags, continuation values, and reciprocal families', () => {
  const records = parseGedcom(synthetic)
  assert.equal(records.map((record) => record.rawText).join(''), synthetic)
  const person = records[1]?.root
  assert.ok(person)
  assert.equal(nodesWithTag(person, 'NOTE')[0]?.children[0]?.value, 'second')
  assert.equal(nodesWithTag(person, 'NOTE')[0]?.children[1]?.tag, 'CONC')
  assert.equal(nodesWithTag(person, '_UNKNOWN')[0]?.children[0]?.tag, '_NESTED')
  const result = validateGedcom(records)
  assert.equal(result.counts.INDI, 2)
  assert.equal(result.pointerIssues.length, 0)
  assert.equal(result.membershipIssues.length, 0)
})

void test('reports unresolved pointers, wrong record types, duplicate xrefs and broken reciprocity', () => {
  const broken = synthetic
    .replace('1 FAMC @F1@\r\n', '')
    .replace('1 SOUR @S1@', '1 SOUR @Imissing@')
    .replace('1 HUSB @I1@', '1 HUSB @S1@')
    .replace('0 TRLR', '0 @I1@ INDI\r\n0 TRLR')
  const result = validateGedcom(parseGedcom(broken))
  assert.equal(result.duplicateXrefs, 1)
  assert.equal(result.pointerIssues.filter((issue) => issue.kind === 'missing').length, 1)
  assert.equal(result.pointerIssues.filter((issue) => issue.kind === 'wrong-type').length, 1)
  assert.equal(result.membershipIssues.length, 2)
})

void test('rejects an invalid level jump and missing trailer', () => {
  assert.throws(() => parseGedcom('0 HEAD\n2 BAD\n0 TRLR\n'), /nesting/)
  assert.throws(() => parseGedcom('0 HEAD\n'), /TRLR/)
})
