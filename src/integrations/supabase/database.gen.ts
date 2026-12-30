export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      citations: {
        Row: {
          event_id: string | null
          family_id: string | null
          gedcom_subtree: NonNullable<Json>
          id: string
          notes: string | null
          page: string | null
          person_id: string | null
          source_id: string | null
          source_text: string | null
        }
        ComputedFields: never
        Insert: {
          event_id?: string | null
          family_id?: string | null
          gedcom_subtree?: NonNullable<Json>
          id?: string
          notes?: string | null
          page?: string | null
          person_id?: string | null
          source_id?: string | null
          source_text?: string | null
        }
        Update: {
          event_id?: string | null
          family_id?: string | null
          gedcom_subtree?: NonNullable<Json>
          id?: string
          notes?: string | null
          page?: string | null
          person_id?: string | null
          source_id?: string | null
          source_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "citations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citations_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citations_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citations_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          date_text: string | null
          family_id: string | null
          gedcom_subtree: NonNullable<Json>
          id: string
          kind: string
          notes: string | null
          person_id: string | null
          place: string | null
        }
        ComputedFields: never
        Insert: {
          date_text?: string | null
          family_id?: string | null
          gedcom_subtree?: NonNullable<Json>
          id?: string
          kind: string
          notes?: string | null
          person_id?: string | null
          place?: string | null
        }
        Update: {
          date_text?: string | null
          family_id?: string | null
          gedcom_subtree?: NonNullable<Json>
          id?: string
          kind?: string
          notes?: string | null
          person_id?: string | null
          place?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "events_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "events_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      families: {
        Row: {
          id: string
          import_id: string | null
          notes: string | null
          record_ordinal: number | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          import_id?: string | null
          notes?: string | null
          record_ordinal?: number | null
        }
        Update: {
          id?: string
          import_id?: string | null
          notes?: string | null
          record_ordinal?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "families_import_id_record_ordinal_fkey"
            columns: ["import_id", "record_ordinal"]
            isOneToOne: false
            referencedRelation: "gedcom_records"
            referencedColumns: ["import_id", "ordinal"]
          },
        ]
      }
      family_change_requests: {
        Row: {
          created_at: string
          id: string
          kind: string
          person_id: string | null
          proposed_changes: NonNullable<Json>
          requested_by: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          person_id?: string | null
          proposed_changes: NonNullable<Json>
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          person_id?: string | null
          proposed_changes?: NonNullable<Json>
          requested_by?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_change_requests_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      family_invitation_links: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          failed_at: string | null
          finalized_at: string | null
          id: string
          native_invitation_id: string | null
          person_id: string
          reserved_at: string | null
          reserved_email: string | null
          revoked_at: string | null
          role: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          failed_at?: string | null
          finalized_at?: string | null
          id?: string
          native_invitation_id?: string | null
          person_id: string
          reserved_at?: string | null
          reserved_email?: string | null
          revoked_at?: string | null
          role: string
          token_hash: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          failed_at?: string | null
          finalized_at?: string | null
          id?: string
          native_invitation_id?: string | null
          person_id?: string
          reserved_at?: string | null
          reserved_email?: string | null
          revoked_at?: string | null
          role?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_invitation_links_native_invitation_id_fkey"
            columns: ["native_invitation_id"]
            isOneToOne: true
            referencedRelation: "family_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_invitation_links_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      family_invitations: {
        Row: {
          auth_user_id: string
          claimed_at: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          invited_email: string
          person_id: string
          revoked_at: string | null
          role: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id: string
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invited_email: string
          person_id: string
          revoked_at?: string | null
          role: string
        }
        Update: {
          auth_user_id?: string
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          invited_email?: string
          person_id?: string
          revoked_at?: string | null
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_invitations_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      family_members: {
        Row: {
          family_id: string
          gedcom_subtree: NonNullable<Json>
          person_id: string
          position: number
          role: string
        }
        ComputedFields: never
        Insert: {
          family_id: string
          gedcom_subtree?: NonNullable<Json>
          person_id: string
          position: number
          role: string
        }
        Update: {
          family_id?: string
          gedcom_subtree?: NonNullable<Json>
          person_id?: string
          position?: number
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_members_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_members_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      family_memberships: {
        Row: {
          created_at: string
          person_id: string | null
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          person_id?: string | null
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          person_id?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_memberships_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: true
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      gedcom_records: {
        Row: {
          import_id: string
          ordinal: number
          raw_text: string
          tag: string
          xref: string | null
        }
        ComputedFields: never
        Insert: {
          import_id: string
          ordinal: number
          raw_text: string
          tag: string
          xref?: string | null
        }
        Update: {
          import_id?: string
          ordinal?: number
          raw_text?: string
          tag?: string
          xref?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "gedcom_records_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "genealogy_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      genealogy_imports: {
        Row: {
          id: string
          imported_at: string
          original_object_path: string | null
          sha256: string
          source_name: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          imported_at?: string
          original_object_path?: string | null
          sha256: string
          source_name: string
        }
        Update: {
          id?: string
          imported_at?: string
          original_object_path?: string | null
          sha256?: string
          source_name?: string
        }
        Relationships: []
      }
      media_references: {
        Row: {
          event_id: string | null
          family_id: string | null
          gedcom_subtree: NonNullable<Json>
          id: string
          object_path: string | null
          original_reference: string | null
          person_id: string | null
          source_id: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          event_id?: string | null
          family_id?: string | null
          gedcom_subtree?: NonNullable<Json>
          id?: string
          object_path?: string | null
          original_reference?: string | null
          person_id?: string | null
          source_id?: string | null
          title?: string | null
        }
        Update: {
          event_id?: string | null
          family_id?: string | null
          gedcom_subtree?: NonNullable<Json>
          id?: string
          object_path?: string | null
          original_reference?: string | null
          person_id?: string | null
          source_id?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_references_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_references_family_id_fkey"
            columns: ["family_id"]
            isOneToOne: false
            referencedRelation: "families"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_references_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_references_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      people: {
        Row: {
          display_name: string
          id: string
          import_id: string | null
          notes: string | null
          record_ordinal: number | null
          sex: string | null
        }
        ComputedFields: never
        Insert: {
          display_name: string
          id?: string
          import_id?: string | null
          notes?: string | null
          record_ordinal?: number | null
          sex?: string | null
        }
        Update: {
          display_name?: string
          id?: string
          import_id?: string | null
          notes?: string | null
          record_ordinal?: number | null
          sex?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "people_import_id_record_ordinal_fkey"
            columns: ["import_id", "record_ordinal"]
            isOneToOne: false
            referencedRelation: "gedcom_records"
            referencedColumns: ["import_id", "ordinal"]
          },
        ]
      }
      research_updates: {
        Row: {
          applied_at: string | null
          applied_import_id: string | null
          base_import_id: string | null
          candidate_projection: NonNullable<Json>
          created_at: string
          created_by: string | null
          diff_summary: NonNullable<Json>
          id: string
          proposals: NonNullable<Json>
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          sha256: string
          source_name: string
          status: string
          submitted_at: string | null
          submitted_by: string | null
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          applied_import_id?: string | null
          base_import_id?: string | null
          candidate_projection: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          diff_summary: NonNullable<Json>
          id?: string
          proposals: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          sha256: string
          source_name: string
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
        }
        Update: {
          applied_at?: string | null
          applied_import_id?: string | null
          base_import_id?: string | null
          candidate_projection?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          diff_summary?: NonNullable<Json>
          id?: string
          proposals?: NonNullable<Json>
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          sha256?: string
          source_name?: string
          status?: string
          submitted_at?: string | null
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "research_updates_applied_import_id_fkey"
            columns: ["applied_import_id"]
            isOneToOne: false
            referencedRelation: "genealogy_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "research_updates_base_import_id_fkey"
            columns: ["base_import_id"]
            isOneToOne: false
            referencedRelation: "genealogy_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      sources: {
        Row: {
          author: string | null
          id: string
          import_id: string | null
          notes: string | null
          publication: string | null
          record_ordinal: number | null
          title: string
        }
        ComputedFields: never
        Insert: {
          author?: string | null
          id?: string
          import_id?: string | null
          notes?: string | null
          publication?: string | null
          record_ordinal?: number | null
          title: string
        }
        Update: {
          author?: string | null
          id?: string
          import_id?: string | null
          notes?: string | null
          publication?: string | null
          record_ordinal?: number | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "sources_import_id_record_ordinal_fkey"
            columns: ["import_id", "record_ordinal"]
            isOneToOne: false
            referencedRelation: "gedcom_records"
            referencedColumns: ["import_id", "ordinal"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_research_update: {
        Args: { p_expected_revision: number; p_update_id: string }
        Returns: string
      }
      claim_family_invitation: {
        Args: Record<PropertyKey, never>
        Returns: {
          person_id: string
          role: string
        }[]
      }
      fail_family_link: { Args: { p_reservation_id: string }; Returns: boolean }
      finalize_family_link: {
        Args: { p_auth_user_id: string; p_reservation_id: string }
        Returns: string
      }
      reserve_family_link: {
        Args: { p_email: string; p_token_hash: string }
        Returns: {
          created_by: string
          expires_at: string
          person_id: string
          reservation_id: string
          role: string
        }[]
      }
      review_family_change_request: {
        Args: { p_decision: string; p_note?: string; p_request_id: string }
        Returns: string
      }
      review_research_update: {
        Args: {
          p_decision: string
          p_expected_revision: number
          p_note?: string
          p_update_id: string
        }
        Returns: number
      }
      revoke_family_link: { Args: { p_link_id: string }; Returns: boolean }
      stage_research_update: {
        Args: {
          p_base_import_id: string
          p_candidate_projection: Json
          p_diff_summary: Json
          p_proposals: Json
          p_sha256: string
          p_source_name: string
        }
        Returns: string
      }
      submit_family_change_request: {
        Args: { p_kind: string; p_person_id: string; p_proposed_changes: Json }
        Returns: string
      }
      submit_research_update: {
        Args: { p_expected_revision: number; p_update_id: string }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
