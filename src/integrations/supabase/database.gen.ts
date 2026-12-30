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
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: []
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
      [_ in never]: never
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
