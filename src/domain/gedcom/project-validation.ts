import type { Projection, Subject } from './project-types.ts'

interface IdIndexes {
  people: Set<string>
  families: Set<string>
  sources: Set<string>
  events: Set<string>
}

function ids(items: { id: string }[]): Set<string> {
  return new Set(items.map((item) => item.id))
}

function nullableRef(index: Set<string>, id: string | null): boolean {
  return id === null || index.has(id)
}

function exactlyOne(values: (string | null)[]): boolean {
  return values.filter((value) => value !== null).length === 1
}

function validSubject(subject: Subject, index: IdIndexes): boolean {
  return nullableRef(index.people, subject.person_id) && nullableRef(index.families, subject.family_id)
}

function validRecords(rows: Projection): number {
  const records = new Map(rows.gedcom_records.map((row) => [row.import_id + ':' + String(row.ordinal), row]))
  const subjects = [...rows.people, ...rows.families, ...rows.sources]
  return subjects.filter((row) => {
    const record = records.get(row.import_id + ':' + String(row.record_ordinal))
    return record?.xref !== row.id
  }).length
}

export function validateProjection(rows: Projection) {
  const index: IdIndexes = {
    people: ids(rows.people),
    families: ids(rows.families),
    sources: ids(rows.sources),
    events: ids(rows.events),
  }
  const duplicateIds = [
    [rows.people.length, index.people.size],
    [rows.families.length, index.families.size],
    [rows.sources.length, index.sources.size],
    [rows.events.length, index.events.size],
    [rows.citations.length, ids(rows.citations).size],
    [rows.media_references.length, ids(rows.media_references).size],
  ].reduce((sum, pair) => sum + (pair[0] ?? 0) - (pair[1] ?? 0), 0)
  return {
    duplicateIds,
    brokenRecordRefs: validRecords(rows),
    brokenMembershipRefs: rows.family_members.filter((row) =>
      !index.families.has(row.family_id) || !index.people.has(row.person_id)).length,
    brokenEventRefs: rows.events.filter((row) =>
      !validSubject(row, index) || !exactlyOne([row.person_id, row.family_id])).length,
    brokenCitationRefs: rows.citations.filter((row) =>
      !validSubject(row, index) || !nullableRef(index.events, row.event_id) ||
      !nullableRef(index.sources, row.source_id) ||
      !exactlyOne([row.person_id, row.family_id, row.event_id]) ||
      !exactlyOne([row.source_id, row.source_text])).length,
    brokenMediaRefs: rows.media_references.filter((row) =>
      !validSubject(row, index) || !nullableRef(index.events, row.event_id) ||
      !nullableRef(index.sources, row.source_id) ||
      !exactlyOne([row.person_id, row.family_id, row.event_id, row.source_id])).length,
  }
}
