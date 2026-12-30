import type { FieldChange, FieldConflict, RowUpdate } from './update-model.ts'
import { equal, fields, sameContent, semanticFields } from './update-model.ts'

interface RowVersions {
  key: string
  base: object | null
  live: object | null
  candidate: object | null
}

function emptyChange(versions: RowVersions): RowUpdate {
  return { ...versions, status: 'unchanged', action: 'keep', safeChanges: [], conflicts: [], reasons: [] }
}

export function review(row: RowUpdate, reason: string): void {
  row.action = 'review'
  if (row.status !== 'missing') row.status = 'conflict'
  row.reasons.push(reason)
}

function compareFields(base: object, live: object, candidate: object) {
  const original = semanticFields(base)
  const current = fields(live)
  const incoming = semanticFields(candidate)
  const safeChanges: FieldChange[] = []
  const conflicts: FieldConflict[] = []
  for (const [field, after] of Object.entries(incoming)) {
    const before = original[field]
    if (equal(before, after, field)) continue
    const actual = current[field]
    if (equal(actual, after, field)) continue
    if (equal(actual, before, field)) safeChanges.push({ field, before: actual, after })
    else conflicts.push({ field, before, live: actual, after })
  }
  return { safeChanges, conflicts }
}

function missingCandidate(row: RowUpdate): RowUpdate {
  const { base, live } = row
  row.status = base === null ? 'manual-only' : 'missing'
  if (base !== null) {
    row.action = 'review'
    row.reasons.push(live !== null && !sameContent(base, live) ? 'candidate-missing-live-edited' : 'candidate-missing')
  }
  return row
}

export function classifyRow(versions: RowVersions): RowUpdate {
  const row = emptyChange(versions)
  const { base, live, candidate } = versions
  if (candidate === null) return missingCandidate(row)
  if (base === null) {
    if (live === null) {
      row.status = 'add'
      row.action = 'insert'
    } else if (!sameContent(live, candidate)) {
      review(row, 'incoming-key-already-exists')
    }
    return row
  }
  if (live === null) {
    review(row, 'live-row-missing')
    return row
  }
  const { safeChanges, conflicts } = compareFields(base, live, candidate)
  row.safeChanges = safeChanges
  row.conflicts = conflicts
  if (conflicts.length) review(row, 'concurrent-field-change')
  else if (safeChanges.length) {
    row.status = 'edit'
    row.action = 'update'
  }
  return row
}
