import type { GedcomRecord } from './parser.ts'
import type { Projection } from './project-types.ts'
import { collectDetails } from './project-details.ts'
import { familyMembers, firstChildText, importIdentity, notes } from './project-helpers.ts'

function projectRecord(record: GedcomRecord, importId: string, rows: Projection) {
  const { root } = record
  rows.gedcom_records.push({
    import_id: importId,
    ordinal: record.ordinal,
    xref: root.xref,
    tag: root.tag,
    raw_text: record.rawText,
  })
  if (!['INDI', 'FAM', 'SOUR'].includes(root.tag)) return
  const identity = importIdentity(record, importId)
  if (root.tag === 'INDI') {
    rows.people.push({
      ...identity,
      display_name: (firstChildText(root, 'NAME') ?? '').replaceAll('/', '').trim(),
      sex: firstChildText(root, 'SEX'),
      notes: notes(root),
    })
  }
  if (root.tag === 'FAM') {
    rows.families.push({ ...identity, notes: notes(root) })
    rows.family_members.push(...familyMembers(root, identity.id))
  }
  if (root.tag === 'SOUR') {
    rows.sources.push({
      ...identity,
      title: firstChildText(root, 'TITL') ?? '',
      author: firstChildText(root, 'AUTH'),
      publication: firstChildText(root, 'PUBL'),
      notes: notes(root),
    })
  }
  collectDetails(root, identity.id, rows)
}

export function projectGedcom(records: GedcomRecord[], importId: string): Projection {
  const rows: Projection = {
    gedcom_records: [],
    people: [],
    families: [],
    family_members: [],
    sources: [],
    events: [],
    citations: [],
    media_references: [],
  }
  for (const record of records) projectRecord(record, importId, rows)
  return rows
}
