import type { Database as GeneratedDatabase, Json } from './database.gen'

type PublicSchema = GeneratedDatabase['public']
type StageArgs = PublicSchema['Functions']['stage_research_update']['Args']

/* Tables and functions of the migrations member_edits, ground_for_the_departed, readings and place_stories. The generated file learns them once they are applied.
   Members only read these tables; every change goes through a proposal. */
interface ReadOnly<Row, Relationships extends unknown[] = []> {
  Row: Row
  ComputedFields: never
  Insert: never
  Update: never
  Relationships: Relationships
}
interface OfPhoto<Name> {
  foreignKeyName: Name
  columns: ['photo_id']
  isOneToOne: false
  referencedRelation: 'photos'
  referencedColumns: ['id']
}
interface Proposals {
  photos: ReadOnly<{
    id: string
    path: string
    kind: string
    original_sha256: string | null
    revision: number
    description: string
    date_text: string | null
  }>
  photo_people: ReadOnly<
    { id: string; photo_id: string; person_id: string | null; name: string | null; x: number | null; y: number | null },
    [OfPhoto<'photo_people_photo_id_fkey'>]
  >
  photo_events: ReadOnly<{ photo_id: string; event_id: string }, [OfPhoto<'photo_events_photo_id_fkey'>]>
  event_details: ReadOnly<{ event_id: string; title: string | null; region: string | null }>
  person_addresses: ReadOnly<{
    id: string
    person_id: string
    address: string
    from_date: string | null
    to_date: string | null
  }>
  portraits: ReadOnly<{ person_id: string; path: string }>
  place_stories: ReadOnly<{
    id: number
    places: string[]
    from_year: number
    to_year: number
    scope: string
    story: string
    source_name: string
    source_url: string
  }>
  readings: ReadOnly<{ id: string; languages: string[]; original: string; translation: string; note: string | null }>
  reading_details: ReadOnly<
    { reading_id: string; kind: string; words: string },
    [
      {
        foreignKeyName: 'reading_details_reading_id_fkey'
        columns: ['reading_id']
        isOneToOne: false
        referencedRelation: 'readings'
        referencedColumns: ['id']
      },
    ]
  >
  citation_readings: ReadOnly<
    { citation_id: string; reading_id: string; fits: string },
    [
      {
        foreignKeyName: 'citation_readings_citation_id_fkey'
        columns: ['citation_id']
        isOneToOne: false
        referencedRelation: 'citations'
        referencedColumns: ['id']
      },
      {
        foreignKeyName: 'citation_readings_reading_id_fkey'
        columns: ['reading_id']
        isOneToOne: false
        referencedRelation: 'readings'
        referencedColumns: ['id']
      },
    ]
  >
  hidden_records: ReadOnly<{ record_kind: string; record_id: string; hidden_at: string; hidden_by: string | null }>
}
interface ProposalFunctions {
  family_pending_changes: {
    Args: Record<PropertyKey, never>
    Returns: {
      id: string
      kind: string
      person_id: string | null
      proposed_changes: NonNullable<Json>
      created_at: string
      author: string | null
      mine: boolean
    }[]
  }
  withdraw_family_change_request: { Args: { p_request_id: string }; Returns: undefined }
  family_person_passed: { Args: { p_person_id: string }; Returns: boolean }
  restore_hidden_record: { Args: { p_kind: string; p_id: string }; Returns: undefined }
}

// PostgreSQL function arguments can accept null; the generated signature
// describes the uuid type but omits nullability for the initial release.
export type Database = Omit<GeneratedDatabase, 'public'> & {
  public: Omit<PublicSchema, 'Functions' | 'Tables'> & {
    Tables: PublicSchema['Tables'] & { [Name in keyof Proposals]: Proposals[Name] }
    Functions: Omit<PublicSchema['Functions'], 'stage_research_update'> & {
      [Name in keyof ProposalFunctions]: ProposalFunctions[Name]
    } & {
      stage_research_update: {
        Args: Omit<StageArgs, 'p_base_import_id'> & { p_base_import_id: string | null }
        Returns: PublicSchema['Functions']['stage_research_update']['Returns']
      }
    }
  }
}
