import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchMedia, parseUrlOutputs } from './map_family_media_helpers.ts'
import type { ArchiveEntry } from './map_family_media_helpers.ts'

const url = 'https://example.invalid/synthetic/asset.jpg'
const path = 'synthetic/fixture.jpg'
const sha256 = 'a'.repeat(64)
const derivative = {
  relative_path: 'webp/full/synthetic.webp', sha256, bytes: 100, width: 20, height: 30, quality: 85,
}
const asset: ArchiveEntry = {
  relative_path: path, original_path: 'originals/' + path, sha256, bytes: 100,
  variants: { preview: derivative, full: derivative },
}
const reference = { id: 'synthetic-row', original_reference: url }

void test('matches exact documented URL-output pair and never guesses from URL basename', () => {
  const outputs = parseUrlOutputs('url = "' + url + '"\noutput = "' + path + '"\n')
  const match = matchMedia(reference, outputs, [asset])
  assert.equal(match.status, 'matched')
  assert.equal(match.method, 'explicit-url-output')
  assert.equal(matchMedia({ ...reference, original_reference: 'https://example.invalid/fixture.jpg' }, outputs, [asset]).status, 'unmatched')
})

void test('conflicting metadata stays ambiguous even when only one output exists', () => {
  const outputs = parseUrlOutputs([
    'url = "' + url + '"', 'output = "' + path + '"',
    'url = "' + url + '"', 'output = "synthetic/other.jpg"',
  ].join('\n'))
  assert.equal(matchMedia(reference, outputs, [asset]).status, 'ambiguous')
})

void test('duplicate identical URL-output pairs do not cause ambiguity', () => {
  const pair = 'url = "' + url + '"\noutput = "' + path + '"\n'
  assert.equal(matchMedia(reference, parseUrlOutputs(pair + pair), [asset]).status, 'matched')
})

void test('local filename matches only literal names and reports duplicates', () => {
  const outputs = new Map<string, Set<string>>()
  const duplicate = { ...asset, relative_path: 'other/fixture.jpg' }
  assert.equal(matchMedia({ ...reference, original_reference: 'fixture.jpg' }, outputs, [asset, duplicate]).status, 'ambiguous')
  assert.equal(matchMedia({ ...reference, original_reference: 'synthetic\\fixture.jpg' }, outputs, [asset, duplicate]).status, 'matched')
  assert.equal(matchMedia({ ...reference, original_reference: 'fixture' }, outputs, [asset]).status, 'unmatched')
})

void test('invalid metadata cannot produce guessed mappings', () => {
  assert.throws(() => parseUrlOutputs('url = "' + url + '"'))
  assert.throws(() => parseUrlOutputs('url = "' + url + '"\nother = "' + path + '"'))
})
