import type { Database as GeneratedDatabase, Json } from './database.gen'

type PublicSchema = GeneratedDatabase['public']
type StageArgs = PublicSchema['Functions']['stage_research_update']['Args']

/* Tables and functions of the migrations member_edits, ground_for_the_departed, readings, place_stories, papers_of_the_living, contacts_of_the_living, admin_overview, members_come_and_go, usage_over_time and villages. The generated file learns them once they are applied.
   Members only read these tables; every change goes through a proposal. */
interface ReadOnly<Row, Relationships extends unknown[] = []> {
  Row: Row
  ComputedFields: never
  Insert: never
  Update: never
  Relationships: Relationships
}
interface OfPhoto<Name, Single = false> {
  foreignKeyName: Name
  columns: ['photo_id']
  isOneToOne: Single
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
  village_maps: ReadOnly<{
    id: string
    title: string
    old_title: string | null
    old_path: string | null
    now_path: string
    width: number
    height: number
    marks: (string | null)[]
    credit: string
    overview: number | null
  }>
  villages: ReadOnly<{ name: string; places: string[]; title: string | null; map_id: string | null }>
  village_points: ReadOnly<{
    id: string
    village: string
    title: string
    kind: string
    house: number | null
    latitude: number | null
    longitude: number | null
    precision_kind: string
    radius_m: number | null
    years: string
    about: string
    source: string
    proof: string
    links: string[]
    note: string
  }>
  village_people: ReadOnly<{
    point_id: string
    person_id: string
    years: string
    doings: string[]
    certainty: string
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
  paper_kinds: ReadOnly<{ kind: string; position: number }>
  photo_papers: ReadOnly<{ photo_id: string; kind: string }, [OfPhoto<'photo_papers_photo_id_fkey', true>]>
  person_contacts: ReadOnly<{ id: string; person_id: string; kind: string; value: string }>
  family_former_members: ReadOnly<{
    user_id: string
    person_id: string | null
    joined_at: string
    left_at: string
    revoked_by: string | null
  }>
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
  person_homes: {
    Args: { p_person_id: string }
    Returns: { id: string; address: string; from_date: string | null; to_date: string | null; short: boolean }[]
  }
  family_person_passed: { Args: { p_person_id: string }; Returns: boolean }
  keep_person_contact: { Args: { p_person_id: string; p_changes: NonNullable<Json> }; Returns: undefined }
  remove_own_contact: { Args: { p_contact_id: string }; Returns: undefined }
  admin_overview: { Args: Record<PropertyKey, never>; Returns: NonNullable<Json> }
  note_usage: { Args: Record<PropertyKey, never>; Returns: undefined }
  admin_members: {
    Args: Record<PropertyKey, never>
    Returns: {
      user_id: string
      role: string
      person_id: string | null
      email: string | null
      joined_at: string
      last_sign_in_at: string | null
    }[]
  }
  admin_former_members: {
    Args: Record<PropertyKey, never>
    Returns: { user_id: string; person_id: string | null; email: string | null; left_at: string }[]
  }
  set_member_role: { Args: { p_user_id: string; p_role: string }; Returns: undefined }
  revoke_member: { Args: { p_user_id: string }; Returns: undefined }
  restore_member: { Args: { p_user_id: string }; Returns: string | null }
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
