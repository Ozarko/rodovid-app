import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import process from 'node:process'
import { parseGedcom } from '../src/domain/gedcom/parser.ts'
import { validateGedcom } from '../src/domain/gedcom/validate.ts'
import { projectGedcom } from '../src/domain/gedcom/project.ts'
import { validateProjection } from '../src/domain/gedcom/project-validation.ts'

function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const item of items) {
    const name = key(item)
    counts[name] = (counts[name] ?? 0) + 1
  }
  return counts
}

async function main() {
  const file = process.argv[2]
  if (!file) throw new Error('Usage: node scripts/gedcom-dry-run.ts <file.ged>')
  const bytes = await readFile(file)
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  const records = parseGedcom(text)
  const result = validateGedcom(records)
  const rebuilt = records.map((record) => record.rawText).join('')
  const byteExact = Buffer.from(rebuilt, 'utf-8').equals(bytes)
  const projected = projectGedcom(records, '00000000-0000-4000-8000-000000000000')
  const projectionChecks = validateProjection(projected)
  const summary = {
    projection: {
      gedcom_records: projected.gedcom_records.length,
      people: projected.people.length,
      families: projected.families.length,
      family_members: projected.family_members.length,
      sources: projected.sources.length,
      events: projected.events.length,
      citations: projected.citations.length,
      media_references: projected.media_references.length,
    },
    projectionChecks,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    byteExact,
    records: records.length,
    counts: result.counts,
    duplicateXrefs: result.duplicateXrefs,
    missingRequiredXrefs: result.missingRequiredXrefs,
    pointerIssues: countBy(result.pointerIssues, (issue) => `${issue.kind}:${issue.tag}`),
    membershipIssues: countBy(result.membershipIssues, (issue) => issue.kind),
  }
  process.stdout.write(JSON.stringify(summary, null, 2) + '\n')
  if (!byteExact || result.duplicateXrefs || result.missingRequiredXrefs || result.pointerIssues.length || result.membershipIssues.length || Object.values(projectionChecks).some((value) => value !== 0)) {
    process.exitCode = 1
  }
}

await main()
