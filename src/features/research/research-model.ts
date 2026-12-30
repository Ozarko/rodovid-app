import { z } from 'zod'
import type { Projection } from '../../domain/gedcom/project-types.ts'
import { parseGedcom } from '../../domain/gedcom/parser.ts'
import { projectGedcom } from '../../domain/gedcom/project.ts'
import { validateGedcom } from '../../domain/gedcom/validate.ts'
import { validateProjection } from '../../domain/gedcom/project-validation.ts'
import { equal } from '../../domain/gedcom/update-model.ts'
import type { UpdateIssue, UpdatePlan } from '../../domain/gedcom/update-plan.ts'

export const tableLabels = {
  people: 'Люди', families: 'Сімʼї', family_members: 'Родинні звʼязки',
  sources: 'Джерела', events: 'Події', citations: 'Посилання на джерела',
  media_references: 'Медіа',
}
const count = z.number().int().nonnegative()
const rowCounts = z.object({ add: count, edit: count, unchanged: count, missing: count, 'manual-only': count, conflict: count })
export const summarySchema = z.object({
  counts: z.object({
    people: rowCounts, families: rowCounts, family_members: rowCounts,
    sources: rowCounts, events: rowCounts, citations: rowCounts, media_references: rowCounts,
  }),
  issues: z.array(z.object({ reason: z.string() })),
})
export type Summary = z.infer<typeof summarySchema>

const rawSnapshot = z.object({
  gedcom_records: z.array(z.object({ import_id: z.uuid(), ordinal: count, raw_text: z.string() })).min(1),
})
export function reconstructBaseline(input: unknown, importId: string): Projection {
  const raw = rawSnapshot.parse(input).gedcom_records
  if (raw.some((record, index) => record.import_id !== importId || record.ordinal !== index)) {
    throw new Error('Invalid baseline provenance')
  }
  const restored = projectGedcom(parseGedcom(raw.map((record) => record.raw_text).join('')), importId)
  if (!equal(restored, input)) throw new Error('Baseline projection mismatch')
  return restored
}

export function emptyProjection(): Projection {
  return projectGedcom([], '')
}

export interface ImportedCandidate {
  sourceName: string
  sha256: string
  projection: Projection
  issues: UpdateIssue[]
}

function issue(reason: string, number: number): UpdateIssue[] {
  return number === 0 ? [] : [{ table: 'snapshot', side: 'candidate', key: null, reason: reason + ':' + String(number) }]
}

export function projectCandidate(bytes: ArrayBuffer, sourceName: string, importId: string, sha256: string): ImportedCandidate {
  // Preserve UTF-8 BOM and line endings exactly; server verifies stored original against SHA-256.
  const original = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  const records = parseGedcom(original)
  const checked = validateGedcom(records)
  if (checked.duplicateXrefs || checked.missingRequiredXrefs) throw new Error('Missing or duplicate record identities')
  const projection = projectGedcom(records, importId)
  const issues = [
    ...issue('pointerIssues', checked.pointerIssues.length),
    ...issue('membershipIssues', checked.membershipIssues.length),
    ...Object.entries(validateProjection(projection)).flatMap(([key, number]) => issue(key, number)),
  ]
  if (projection.gedcom_records.map((record) => record.raw_text).join('') !== original) throw new Error('Incomplete original')
  return { sourceName, sha256, projection, issues }
}

export interface Preview extends ImportedCandidate {
  baseImportId: string | null
  plan: UpdatePlan
}

export function blockingRows(summary: Summary): number {
  return Object.values(summary.counts).reduce((total, row) => total + row.conflict + row.missing, 0)
}

export function hasBlockers(summary: Summary): boolean {
  return summary.issues.length > 0 || blockingRows(summary) > 0
}

const proposal = z.object({
  action: z.enum(['insert', 'update', 'keep', 'review']),
  status: z.enum(['add', 'edit', 'unchanged', 'missing', 'manual-only', 'conflict']),
  conflicts: z.array(z.unknown()), reasons: z.array(z.string()),
})
const proposalsSchema = z.object({
  people: z.array(proposal), families: z.array(proposal), family_members: z.array(proposal),
  sources: z.array(proposal), events: z.array(proposal), citations: z.array(proposal), media_references: z.array(proposal),
})
export function countReviewRows(input: unknown): number {
  return Object.values(proposalsSchema.parse(input)).flat()
    .filter((row) => row.action === 'review' || row.status === 'conflict' || row.conflicts.length > 0).length
}


