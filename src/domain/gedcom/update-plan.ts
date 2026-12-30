import type { Projection } from './project-types.ts'
import type { LiveProjection, RowUpdate, UpdateIssue, UpdatePlan, UpdateSide, UpdateStatus, UpdateTable } from './update-model.ts'
import { fields, rowKey, UPDATE_TABLES } from './update-model.ts'
import { classifyRow } from './update-classify.ts'
import { checkIdentity } from './update-identity.ts'
import { validateProjection } from './project-validation.ts'

export type { LiveProjection, RowUpdate, UpdateIssue, UpdatePlan, UpdateStatus, UpdateTable } from './update-model.ts'

interface PlanInput {
  base: LiveProjection
  live: LiveProjection
  candidate: LiveProjection
  issues: UpdateIssue[]
}

function indexRows(rows: readonly object[], table: UpdateTable, side: UpdateSide, issues: UpdateIssue[]) {
  const result = new Map<string, object>()
  for (const row of rows) {
    const key = rowKey(table, row)
    if (key === null || result.has(key)) {
      issues.push({ table, key, side, reason: key === null ? 'invalid-key' : 'duplicate-key' })
      continue
    }
    result.set(key, row)
  }
  return result
}

function compareTable(table: UpdateTable, input: PlanInput): RowUpdate[] {
  const base = indexRows(input.base[table], table, 'base', input.issues)
  const live = indexRows(input.live[table], table, 'live', input.issues)
  const candidate = indexRows(input.candidate[table], table, 'candidate', input.issues)
  const keys = new Set([...base.keys(), ...live.keys(), ...candidate.keys()])
  const rows = [...keys].sort().map((key) => classifyRow({
    key, base: base.get(key) ?? null, live: live.get(key) ?? null, candidate: candidate.get(key) ?? null,
  }))
  checkIdentity(table, rows)
  return rows
}

function count(rows: RowUpdate[]): Record<UpdateStatus, number> {
  const result = { add: 0, edit: 0, unchanged: 0, missing: 0, 'manual-only': 0, conflict: 0 }
  for (const row of rows) result[row.status]++
  return result
}

function checkProjection(snapshot: Projection, side: 'base' | 'candidate', issues: UpdateIssue[]): void {
  for (const [reason, value] of Object.entries(validateProjection(snapshot))) {
    if (value !== 0) issues.push({ table: 'snapshot', side, key: null, reason: reason + ':' + String(value) })
  }
  const keys = new Set<string>()
  const xrefs = new Set<string>()
  const importIds = new Set<string>()
  for (const row of snapshot.gedcom_records) {
    const key = JSON.stringify([row.import_id, row.ordinal])
    if (keys.has(key)) issues.push({ table: 'snapshot', side, key, reason: 'duplicate-record' })
    keys.add(key)
    importIds.add(row.import_id)
    if (row.xref !== null) {
      if (xrefs.has(row.xref)) issues.push({ table: 'snapshot', side, key: row.xref, reason: 'duplicate-xref' })
      xrefs.add(row.xref)
    }
  }
  if (importIds.size > 1) issues.push({ table: 'snapshot', side, key: null, reason: 'mixed-import-ids' })
}

function checkTypeLinks(snapshot: Projection, side: 'base' | 'candidate', issues: UpdateIssue[]): void {
  const records = new Map(snapshot.gedcom_records.map((row) => [row.xref, row.tag]))
  for (const [table, tag] of [['people', 'INDI'], ['families', 'FAM'], ['sources', 'SOUR']] as const) {
    for (const row of snapshot[table]) {
      if (records.get(row.id) !== tag) issues.push({ table, side, key: row.id, reason: 'record-type-mismatch' })
    }
  }
}

function checkRecordTypes(input: PlanInput): void {
  const known = new Map<unknown, UpdateTable>()
  for (const table of ['people', 'families', 'sources'] as const) {
    for (const row of [...input.base[table], ...input.live[table]]) known.set(fields(row).id, table)
  }
  for (const table of ['people', 'families', 'sources'] as const) {
    for (const row of input.candidate[table]) {
      const id = fields(row).id
      const previous = known.get(id)
      if (previous !== undefined && previous !== table) {
        input.issues.push({ table, side: 'candidate', reason: 'record-type-changed', key: typeof id === 'string' ? id : null })
      }
    }
  }
}

/**
 * Plans an append-only import against the last accepted source snapshot.
 * Consumers must block application when issues exist, require review rows to be
 * resolved, and recheck live rows in the eventual atomic write transaction.
 * Raw records are archived separately; existing provenance is never overwritten.
 */
export function planGedcomUpdate(base: Projection, live: LiveProjection, candidate: Projection): UpdatePlan {
  const issues: UpdateIssue[] = []
  const input = { base, live, candidate, issues }
  checkProjection(base, 'base', issues)
  checkProjection(candidate, 'candidate', issues)
  checkTypeLinks(base, 'base', issues)
  checkTypeLinks(candidate, 'candidate', issues)
  checkRecordTypes(input)
  const tables = Object.fromEntries(UPDATE_TABLES.map((table) => [table, compareTable(table, input)])) as UpdatePlan['tables']
  const counts = Object.fromEntries(UPDATE_TABLES.map((table) => [table, count(tables[table])])) as UpdatePlan['counts']
  return { snapshot: structuredClone(candidate.gedcom_records), tables, counts, issues }
}
