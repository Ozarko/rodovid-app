export interface JsonNode {
  [key: string]: string | number | null | JsonNode[]
  level: number
  tag: string
  xref: string | null
  value: string
  lineNumber: number
  children: JsonNode[]
}

export interface RecordRow {
  import_id: string
  ordinal: number
  xref: string | null
  tag: string
  raw_text: string
}

interface ImportedRow {
  id: string
  import_id: string
  record_ordinal: number
}

export interface PersonRow extends ImportedRow {
  display_name: string
  sex: string | null
  notes: string | null
}

export interface FamilyRow extends ImportedRow {
  notes: string | null
}

export type FamilyRole = 'husband' | 'wife' | 'child'

export interface FamilyMemberRow {
  family_id: string
  person_id: string
  role: FamilyRole
  position: number
  gedcom_subtree: JsonNode
}

export interface SourceRow extends ImportedRow {
  title: string
  author: string | null
  publication: string | null
  notes: string | null
}

export interface Subject {
  person_id: string | null
  family_id: string | null
}

export interface EventRow extends Subject {
  id: string
  kind: string
  date_text: string | null
  place: string | null
  notes: string | null
  gedcom_subtree: JsonNode
}

export interface CitationRow extends Subject {
  id: string
  event_id: string | null
  source_id: string | null
  source_text: string | null
  page: string | null
  notes: string | null
  gedcom_subtree: JsonNode
}

export interface MediaRow extends Subject {
  id: string
  event_id: string | null
  source_id: string | null
  original_reference: string | null
  object_path: string | null
  title: string | null
  gedcom_subtree: JsonNode
}

export interface Projection {
  gedcom_records: RecordRow[]
  people: PersonRow[]
  families: FamilyRow[]
  family_members: FamilyMemberRow[]
  sources: SourceRow[]
  events: EventRow[]
  citations: CitationRow[]
  media_references: MediaRow[]
}
