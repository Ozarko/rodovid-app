import type { Projection } from './project-types.ts'

export type UpdateTable = Exclude<keyof Projection, 'gedcom_records'>
export type LiveProjection = Readonly<Record<UpdateTable, readonly object[]>>
export type UpdateStatus = 'add' | 'edit' | 'unchanged' | 'missing' | 'manual-only' | 'conflict'
export type UpdateAction = 'insert' | 'update' | 'keep' | 'review'
export type UpdateSide = 'base' | 'live' | 'candidate'

export interface FieldChange {
  field: string
  before: unknown
  after: unknown
}

export interface FieldConflict extends FieldChange {
  live: unknown
}

export interface RowUpdate {
  key: string
  status: UpdateStatus
  action: UpdateAction
  base: object | null
  live: object | null
  candidate: object | null
  safeChanges: FieldChange[]
  conflicts: FieldConflict[]
  reasons: string[]
}

export interface UpdateIssue {
  table: UpdateTable | 'snapshot'
  side: UpdateSide
  key: string | null
  reason: string
}

export interface UpdatePlan {
  snapshot: Projection['gedcom_records']
  tables: Record<UpdateTable, RowUpdate[]>
  counts: Record<UpdateTable, Record<UpdateStatus, number>>
  issues: UpdateIssue[]
}

export const UPDATE_TABLES: readonly UpdateTable[] = [
  'people', 'families', 'family_members', 'sources', 'events', 'citations', 'media_references',
]

export function fields(row: object): Record<string, unknown> {
  return row as Record<string, unknown>
}

export function rowKey(table: UpdateTable, row: object): string | null {
  const value = fields(row)
  if (table !== 'family_members') return typeof value.id === 'string' && value.id !== '' ? value.id : null
  const identity = [value.family_id, value.person_id, value.role]
  if (identity.some((item) => typeof item !== 'string' || item === '')) return null
  return JSON.stringify(identity)
}

function canonical(value: unknown, subtree = false): unknown {
  if (Array.isArray(value)) return value.map((item: unknown) => canonical(item, subtree))
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(Object.entries(fields(value))
    .filter(([key]) => !(subtree && key === 'lineNumber'))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, item]) => [key, canonical(item, subtree || key === 'gedcom_subtree')]))
}

export function equal(a: unknown, b: unknown, field?: string): boolean {
  return JSON.stringify(canonical(a, field === 'gedcom_subtree')) ===
    JSON.stringify(canonical(b, field === 'gedcom_subtree'))
}

const NON_SEMANTIC = new Set(['id', 'import_id', 'record_ordinal', 'created_at', 'updated_at'])

export function semanticFields(row: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields(row)).filter(([key]) => !NON_SEMANTIC.has(key)))
}

export function sameContent(a: object, b: object): boolean {
  return equal(semanticFields(a), semanticFields(b))
}
