import type { Database as GeneratedDatabase } from './database.gen'

type PublicSchema = GeneratedDatabase['public']
type StageArgs = PublicSchema['Functions']['stage_research_update']['Args']

// PostgreSQL function arguments can accept null; the generated signature
// describes the uuid type but omits nullability for the initial release.
export type Database = Omit<GeneratedDatabase, 'public'> & {
  public: Omit<PublicSchema, 'Functions'> & {
    Functions: Omit<PublicSchema['Functions'], 'stage_research_update'> & {
      stage_research_update: {
        Args: Omit<StageArgs, 'p_base_import_id'> & { p_base_import_id: string | null }
        Returns: PublicSchema['Functions']['stage_research_update']['Returns']
      }
    }
  }
}
