import type { RowUpdate, UpdateTable } from './update-model.ts'
import { equal, fields, semanticFields } from './update-model.ts'
import { review } from './update-classify.ts'

const PATH_TABLES = new Set<UpdateTable>(['events', 'citations', 'media_references'])

function rootId(key: string): string {
  return /^(@[^@]+@):\d+(?:\.\d+)*$/.exec(key)?.[1] ?? key
}

function stableAnchor(row: object): unknown[] {
  const value = fields(row)
  return [value.kind, value.person_id, value.family_id, value.event_id, value.source_id,
    value.original_reference]
}

function detailContent(row: object): Record<string, unknown> {
  const values = semanticFields(row)
  delete values.object_path
  return values
}

function movedDetail(row: RowUpdate, siblings: RowUpdate[]): boolean {
  if (row.candidate === null) return false
  const candidate = row.candidate
  return siblings.some((other) => other.key !== row.key && other.base !== null &&
    equal(detailContent(other.base), detailContent(candidate)))
}

function ambiguousDetail(row: RowUpdate, siblings: RowUpdate[]): boolean {
  if (row.base === null || row.candidate === null) return false
  const anchor = stableAnchor(row.base)
  if (!equal(anchor, stableAnchor(row.candidate))) return true
  return siblings.some((other) => other.key !== row.key &&
    [other.base, other.candidate].some((version) => version !== null && equal(anchor, stableAnchor(version))))
}

function checkLinkedMedia(row: RowUpdate): void {
  if (row.base === null || row.live === null || row.candidate === null) return
  const actual = fields(row.live)
  const changedFile = !equal(fields(row.base).original_reference, fields(row.candidate).original_reference)
  if (actual.object_path !== null && actual.object_path !== undefined && changedFile) review(row, 'linked-media-file-changed')
}

function checkPaths(rows: RowUpdate[]) {
  for (const row of rows) {
    if (row.action !== 'update' && row.action !== 'insert') continue
    // Index-derived IDs can change when siblings are inserted, removed or reordered.
    const siblings = rows.filter((other) => rootId(other.key) === rootId(row.key))
    const moved = movedDetail(row, siblings)
    const ambiguous = ambiguousDetail(row, siblings)
    if (moved || ambiguous) review(row, 'derived-id-ambiguous')
    checkLinkedMedia(row)
  }
}

function slot(row: object): string {
  const value = fields(row)
  return JSON.stringify([value.family_id, value.role, value.position])
}

function checkMemberships(rows: RowUpdate[]) {
  for (const row of rows) {
    if (row.action !== 'update' && row.action !== 'insert') continue
    if (row.candidate === null) continue
    const targetSlot = slot(row.candidate)
    if (rows.some((other) => other.key !== row.key && other.live !== null && slot(other.live) === targetSlot)) {
      review(row, 'membership-position-occupied')
    }
  }
}

export function checkIdentity(table: UpdateTable, rows: RowUpdate[]): void {
  if (PATH_TABLES.has(table)) checkPaths(rows)
  if (table === 'family_members') checkMemberships(rows)
}
