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
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      author_aliases: {
        Row: {
          author_id: string
          created_at: string
          id: string
          is_verified: boolean
          name: string
          normalized_name: string
          source: string | null
        }
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          is_verified?: boolean
          name: string
          normalized_name: string
          source?: string | null
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          is_verified?: boolean
          name?: string
          normalized_name?: string
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "author_aliases_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "authors"
            referencedColumns: ["id"]
          },
        ]
      }
      authors: {
        Row: {
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      book_authors: {
        Row: {
          author_id: string
          author_order: number
          book_id: string
        }
        Insert: {
          author_id: string
          author_order?: number
          book_id: string
        }
        Update: {
          author_id?: string
          author_order?: number
          book_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "book_authors_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "authors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "book_authors_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      books: {
        Row: {
          cover_source: string
          cover_storage_path: string | null
          cover_url: string | null
          created_at: string
          description: string | null
          external_source_id: string | null
          id: string
          language: string | null
          metadata_source: string
          primary_isbn: string | null
          publication_year: number | null
          publisher: string | null
          subtitle: string | null
          title: string
          updated_at: string
          work_id: string
        }
        Insert: {
          cover_source?: string
          cover_storage_path?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          external_source_id?: string | null
          id?: string
          language?: string | null
          metadata_source?: string
          primary_isbn?: string | null
          publication_year?: number | null
          publisher?: string | null
          subtitle?: string | null
          title: string
          updated_at?: string
          work_id: string
        }
        Update: {
          cover_source?: string
          cover_storage_path?: string | null
          cover_url?: string | null
          created_at?: string
          description?: string | null
          external_source_id?: string | null
          id?: string
          language?: string | null
          metadata_source?: string
          primary_isbn?: string | null
          publication_year?: number | null
          publisher?: string | null
          subtitle?: string | null
          title?: string
          updated_at?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "books_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      edition_identifiers: {
        Row: {
          created_at: string
          edition_id: string
          id: string
          identifier_type: string
          identifier_value: string
          source: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          edition_id: string
          id?: string
          identifier_type: string
          identifier_value: string
          source?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          edition_id?: string
          id?: string
          identifier_type?: string
          identifier_value?: string
          source?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "edition_identifiers_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
        ]
      }
      genres: {
        Row: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          normalized_name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          normalized_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      library_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          normalized_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          normalized_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          normalized_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_categories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      library_notes: {
        Row: {
          body: string
          created_at: string
          entry_id: string
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          entry_id: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          entry_id?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_library_notes_owned_entry"
            columns: ["entry_id", "user_id"]
            isOneToOne: false
            referencedRelation: "user_library_entries"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "library_notes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      library_quotes: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          location: string | null
          quote_text: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          location?: string | null
          quote_text: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          location?: string | null
          quote_text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_library_quotes_owned_entry"
            columns: ["entry_id", "user_id"]
            isOneToOne: false
            referencedRelation: "user_library_entries"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "library_quotes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      metadata_enrichment_evidence: {
        Row: {
          book_id: string | null
          canonical_value: string
          confidence: string
          created_at: string
          field_name: string
          id: string
          mapping_strategy: string | null
          provider_record_id: string
          source_provider: string
          source_url: string | null
          source_value: string | null
          work_id: string
        }
        Insert: {
          book_id?: string | null
          canonical_value: string
          confidence: string
          created_at?: string
          field_name: string
          id?: string
          mapping_strategy?: string | null
          provider_record_id: string
          source_provider: string
          source_url?: string | null
          source_value?: string | null
          work_id: string
        }
        Update: {
          book_id?: string | null
          canonical_value?: string
          confidence?: string
          created_at?: string
          field_name?: string
          id?: string
          mapping_strategy?: string | null
          provider_record_id?: string
          source_provider?: string
          source_url?: string | null
          source_value?: string | null
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "metadata_enrichment_evidence_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "metadata_enrichment_evidence_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      potential_work_duplicates: {
        Row: {
          confidence_score: number
          created_at: string
          id: string
          match_reason: string
          status: string
          updated_at: string
          work_id_1: string
          work_id_2: string
        }
        Insert: {
          confidence_score: number
          created_at?: string
          id?: string
          match_reason: string
          status?: string
          updated_at?: string
          work_id_1: string
          work_id_2: string
        }
        Update: {
          confidence_score?: number
          created_at?: string
          id?: string
          match_reason?: string
          status?: string
          updated_at?: string
          work_id_1?: string
          work_id_2?: string
        }
        Relationships: [
          {
            foreignKeyName: "potential_work_duplicates_work_id_1_fkey"
            columns: ["work_id_1"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "potential_work_duplicates_work_id_2_fkey"
            columns: ["work_id_2"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          is_public: boolean
          preferred_language: string
          public_slug: string | null
          updated_at: string
          username: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          is_public?: boolean
          preferred_language?: string
          public_slug?: string | null
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          is_public?: boolean
          preferred_language?: string
          public_slug?: string | null
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      user_library_entries: {
        Row: {
          added_at: string
          book_id: string
          id: string
          is_shared: boolean
          preferred_edition_id: string | null
          rating: number | null
          read_at: string | null
          share_token: string
          started_at: string | null
          status: Database["public"]["Enums"]["book_status"]
          updated_at: string
          user_id: string
          work_id: string
        }
        Insert: {
          added_at?: string
          book_id: string
          id?: string
          is_shared?: boolean
          preferred_edition_id?: string | null
          rating?: number | null
          read_at?: string | null
          share_token?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["book_status"]
          updated_at?: string
          user_id: string
          work_id: string
        }
        Update: {
          added_at?: string
          book_id?: string
          id?: string
          is_shared?: boolean
          preferred_edition_id?: string | null
          rating?: number | null
          read_at?: string | null
          share_token?: string
          started_at?: string | null
          status?: Database["public"]["Enums"]["book_status"]
          updated_at?: string
          user_id?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_library_entries_book_id_fkey"
            columns: ["book_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_library_entries_preferred_edition_id_fkey"
            columns: ["preferred_edition_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_library_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_library_entries_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      user_library_entry_categories: {
        Row: {
          category_id: string
          created_at: string
          entry_id: string
        }
        Insert: {
          category_id: string
          created_at?: string
          entry_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          entry_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_library_entry_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "library_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_library_entry_categories_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "user_library_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      user_owned_editions: {
        Row: {
          acquisition_source: string | null
          added_at: string
          edition_id: string
          id: string
          quantity: number
          user_library_entry_id: string
        }
        Insert: {
          acquisition_source?: string | null
          added_at?: string
          edition_id: string
          id?: string
          quantity?: number
          user_library_entry_id: string
        }
        Update: {
          acquisition_source?: string | null
          added_at?: string
          edition_id?: string
          id?: string
          quantity?: number
          user_library_entry_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_owned_editions_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_owned_editions_user_library_entry_id_fkey"
            columns: ["user_library_entry_id"]
            isOneToOne: false
            referencedRelation: "user_library_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      user_provider_credentials: {
        Row: {
          auth_tag: string
          created_at: string
          enabled_capabilities: string[]
          encrypted_key: string
          endpoint_url: string | null
          id: string
          is_active: boolean
          iv: string
          key_version: string
          last_health_status: string | null
          last_used_at: string | null
          masked_key: string
          preferred_model: string | null
          provider_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          auth_tag: string
          created_at?: string
          enabled_capabilities?: string[]
          encrypted_key: string
          endpoint_url?: string | null
          id?: string
          is_active?: boolean
          iv: string
          key_version?: string
          last_health_status?: string | null
          last_used_at?: string | null
          masked_key: string
          preferred_model?: string | null
          provider_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth_tag?: string
          created_at?: string
          enabled_capabilities?: string[]
          encrypted_key?: string
          endpoint_url?: string | null
          id?: string
          is_active?: boolean
          iv?: string
          key_version?: string
          last_health_status?: string | null
          last_used_at?: string | null
          masked_key?: string
          preferred_model?: string | null
          provider_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_provider_usage_logs: {
        Row: {
          accepted_count: number | null
          capability: string
          created_at: string
          error_category: string | null
          id: string
          image_count: number
          latency_ms: number
          model: string
          provider_id: string
          rejected_count: number | null
          request_count: number
          success: boolean
          suggestions_count: number | null
          tokens_used: number | null
          user_id: string
        }
        Insert: {
          accepted_count?: number | null
          capability: string
          created_at?: string
          error_category?: string | null
          id?: string
          image_count?: number
          latency_ms: number
          model: string
          provider_id: string
          rejected_count?: number | null
          request_count?: number
          success: boolean
          suggestions_count?: number | null
          tokens_used?: number | null
          user_id: string
        }
        Update: {
          accepted_count?: number | null
          capability?: string
          created_at?: string
          error_category?: string | null
          id?: string
          image_count?: number
          latency_ms?: number
          model?: string
          provider_id?: string
          rejected_count?: number | null
          request_count?: number
          success?: boolean
          suggestions_count?: number | null
          tokens_used?: number | null
          user_id?: string
        }
        Relationships: []
      }
      user_scan_identity_hints: {
        Row: {
          confirmation_count: number
          created_at: string
          edition_id: string | null
          id: string
          isbn13: string | null
          last_confirmed_at: string
          normalized_author: string
          normalized_title: string
          normalized_visible_text: string
          provider: string | null
          provider_record_id: string | null
          updated_at: string
          user_id: string
          work_id: string
        }
        Insert: {
          confirmation_count?: number
          created_at?: string
          edition_id?: string | null
          id?: string
          isbn13?: string | null
          last_confirmed_at?: string
          normalized_author: string
          normalized_title: string
          normalized_visible_text: string
          provider?: string | null
          provider_record_id?: string | null
          updated_at?: string
          user_id: string
          work_id: string
        }
        Update: {
          confirmation_count?: number
          created_at?: string
          edition_id?: string | null
          id?: string
          isbn13?: string | null
          last_confirmed_at?: string
          normalized_author?: string
          normalized_title?: string
          normalized_visible_text?: string
          provider?: string | null
          provider_record_id?: string | null
          updated_at?: string
          user_id?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_scan_identity_hints_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "books"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_scan_identity_hints_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      user_scan_preferences: {
        Row: {
          ask_before_send: boolean
          consent_given_at: string | null
          created_at: string
          fallback_model: string | null
          max_ai_requests_per_scan: number
          preferred_model: string | null
          preferred_provider_id: string | null
          scan_mode: string
          unresolved_only: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          ask_before_send?: boolean
          consent_given_at?: string | null
          created_at?: string
          fallback_model?: string | null
          max_ai_requests_per_scan?: number
          preferred_model?: string | null
          preferred_provider_id?: string | null
          scan_mode?: string
          unresolved_only?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          ask_before_send?: boolean
          consent_given_at?: string | null
          created_at?: string
          fallback_model?: string | null
          max_ai_requests_per_scan?: number
          preferred_model?: string | null
          preferred_provider_id?: string | null
          scan_mode?: string
          unresolved_only?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_work_match_decisions: {
        Row: {
          created_at: string
          decision: string
          id: string
          source: string
          user_id: string
          work_id_1: string
          work_id_2: string
        }
        Insert: {
          created_at?: string
          decision: string
          id?: string
          source?: string
          user_id: string
          work_id_1: string
          work_id_2: string
        }
        Update: {
          created_at?: string
          decision?: string
          id?: string
          source?: string
          user_id?: string
          work_id_1?: string
          work_id_2?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_work_match_decisions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_work_match_decisions_work_id_1_fkey"
            columns: ["work_id_1"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_work_match_decisions_work_id_2_fkey"
            columns: ["work_id_2"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      work_authors: {
        Row: {
          author_id: string
          author_order: number
          role: string
          work_id: string
        }
        Insert: {
          author_id: string
          author_order?: number
          role?: string
          work_id: string
        }
        Update: {
          author_id?: string
          author_order?: number
          role?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_authors_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "authors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_authors_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      work_external_identifiers: {
        Row: {
          created_at: string
          id: string
          identifier_type: string
          identifier_value: string
          source: string
          updated_at: string
          work_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          identifier_type: string
          identifier_value: string
          source: string
          updated_at?: string
          work_id: string
        }
        Update: {
          created_at?: string
          id?: string
          identifier_type?: string
          identifier_value?: string
          source?: string
          updated_at?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_external_identifiers_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      work_genres: {
        Row: {
          created_at: string
          genre_id: string
          source: string
          work_id: string
        }
        Insert: {
          created_at?: string
          genre_id: string
          source?: string
          work_id: string
        }
        Update: {
          created_at?: string
          genre_id?: string
          source?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_genres_genre_id_fkey"
            columns: ["genre_id"]
            isOneToOne: false
            referencedRelation: "genres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_genres_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      work_merge_audit: {
        Row: {
          affected_edition_ids: Json
          affected_entry_ids: Json
          created_at: string
          destination_work_id: string
          id: string
          merge_evidence: string
          performed_by: string
          preserved_read_at: string | null
          preserved_status: string | null
          source_work_id: string
        }
        Insert: {
          affected_edition_ids?: Json
          affected_entry_ids?: Json
          created_at?: string
          destination_work_id: string
          id?: string
          merge_evidence: string
          performed_by?: string
          preserved_read_at?: string | null
          preserved_status?: string | null
          source_work_id: string
        }
        Update: {
          affected_edition_ids?: Json
          affected_entry_ids?: Json
          created_at?: string
          destination_work_id?: string
          id?: string
          merge_evidence?: string
          performed_by?: string
          preserved_read_at?: string | null
          preserved_status?: string | null
          source_work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_merge_audit_destination_work_id_fkey"
            columns: ["destination_work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      work_titles: {
        Row: {
          created_at: string
          external_source_id: string | null
          id: string
          is_verified: boolean
          language: string | null
          normalized_title: string
          source: string | null
          title: string
          title_type: string
          updated_at: string
          work_id: string
        }
        Insert: {
          created_at?: string
          external_source_id?: string | null
          id?: string
          is_verified?: boolean
          language?: string | null
          normalized_title: string
          source?: string | null
          title: string
          title_type?: string
          updated_at?: string
          work_id: string
        }
        Update: {
          created_at?: string
          external_source_id?: string | null
          id?: string
          is_verified?: boolean
          language?: string | null
          normalized_title?: string
          source?: string | null
          title?: string
          title_type?: string
          updated_at?: string
          work_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_titles_work_id_fkey"
            columns: ["work_id"]
            isOneToOne: false
            referencedRelation: "works"
            referencedColumns: ["id"]
          },
        ]
      }
      works: {
        Row: {
          canonical_description: string | null
          canonical_title: string
          created_at: string
          first_publication_year: number | null
          id: string
          normalized_canonical_title: string
          original_language: string | null
          original_title: string | null
          updated_at: string
        }
        Insert: {
          canonical_description?: string | null
          canonical_title: string
          created_at?: string
          first_publication_year?: number | null
          id?: string
          normalized_canonical_title: string
          original_language?: string | null
          original_title?: string | null
          updated_at?: string
        }
        Update: {
          canonical_description?: string | null
          canonical_title?: string
          created_at?: string
          first_publication_year?: number | null
          id?: string
          normalized_canonical_title?: string
          original_language?: string | null
          original_title?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_identified_book_to_library: {
        Args: {
          p_author_name: string
          p_cover_source?: string
          p_cover_storage_path?: string
          p_cover_url?: string
          p_description?: string
          p_external_source_id?: string
          p_isbn_10?: string
          p_isbn_13?: string
          p_language?: string
          p_metadata_source?: string
          p_publication_year?: number
          p_publisher?: string
          p_read_at?: string
          p_status?: Database["public"]["Enums"]["book_status"]
          p_title: string
        }
        Returns: Json
      }
      add_manual_book_to_library: {
        Args: {
          p_author_name: string
          p_cover_url?: string
          p_publication_year?: number
          p_read_at?: string
          p_status?: Database["public"]["Enums"]["book_status"]
          p_title: string
        }
        Returns: string
      }
      apply_library_metadata_enrichment: {
        Args: {
          p_cover_storage_path?: string
          p_cover_url?: string
          p_description?: string
          p_entry_id: string
          p_expected_book_id: string
          p_expected_work_id: string
          p_field_evidence?: Json
          p_genres?: Json
          p_language?: string
          p_publication_year?: number
          p_publisher?: string
          p_subtitle?: string
          p_user_id: string
        }
        Returns: Json
      }
      bulk_organize_library_entries: {
        Args: {
          p_action: string
          p_category_id?: string
          p_entry_ids: string[]
          p_status?: Database["public"]["Enums"]["book_status"]
        }
        Returns: Json
      }
      classify_library_candidate: { Args: { p_candidate: Json }; Returns: Json }
      clean_isbn: { Args: { p_isbn: string }; Returns: string }
      get_public_library_entries: {
        Args: { p_user_id: string }
        Returns: {
          added_at: string
          book_id: string
          cover_url: string
          description: string
          id: string
          is_shared: boolean
          language: string
          primary_isbn: string
          publication_year: number
          publisher: string
          read_at: string
          share_token: string
          started_at: string
          status: Database["public"]["Enums"]["book_status"]
          subtitle: string
          title: string
          updated_at: string
          user_id: string
          work_id: string
          author_names: string[]
        }[]
      }
      get_public_shared_entry: {
        Args: { p_token: string }
        Returns: {
          added_at: string
          book_id: string
          cover_url: string
          description: string
          id: string
          is_shared: boolean
          language: string
          primary_isbn: string
          publication_year: number
          publisher: string
          read_at: string
          share_token: string
          started_at: string
          status: Database["public"]["Enums"]["book_status"]
          subtitle: string
          title: string
          updated_at: string
          user_id: string
          work_id: string
          author_names: string[]
        }[]
      }
      get_canonical_isbn13: { Args: { p_isbn: string }; Returns: string }
      import_library_backup: { Args: { p_books: Json }; Returns: Json }
      isbn10_to_isbn13: { Args: { p_isbn10: string }; Returns: string }
      normalize_author_name: { Args: { p_text: string }; Returns: string }
      normalize_title_text: { Args: { p_text: string }; Returns: string }
      preview_library_backup: { Args: { p_books: Json }; Returns: Json }
      resolve_and_process_library_candidate: {
        Args: { p_candidate: Json }
        Returns: Json
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      book_status: "read" | "reading" | "want_to_read" | "to_buy"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  storage: {
    Tables: {
      buckets: {
        Row: {
          allowed_mime_types: string[] | null
          avif_autodetection: boolean | null
          created_at: string | null
          file_size_limit: number | null
          id: string
          name: string
          owner: string | null
          owner_id: string | null
          public: boolean | null
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string | null
        }
        Insert: {
          allowed_mime_types?: string[] | null
          avif_autodetection?: boolean | null
          created_at?: string | null
          file_size_limit?: number | null
          id: string
          name: string
          owner?: string | null
          owner_id?: string | null
          public?: boolean | null
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string | null
        }
        Update: {
          allowed_mime_types?: string[] | null
          avif_autodetection?: boolean | null
          created_at?: string | null
          file_size_limit?: number | null
          id?: string
          name?: string
          owner?: string | null
          owner_id?: string | null
          public?: boolean | null
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string | null
        }
        Relationships: []
      }
      buckets_analytics: {
        Row: {
          created_at: string
          deleted_at: string | null
          format: string
          id: string
          name: string
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          deleted_at?: string | null
          format?: string
          id?: string
          name: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          format?: string
          id?: string
          name?: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Relationships: []
      }
      buckets_vectors: {
        Row: {
          created_at: string
          id: string
          type: Database["storage"]["Enums"]["buckettype"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          id: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          type?: Database["storage"]["Enums"]["buckettype"]
          updated_at?: string
        }
        Relationships: []
      }
      migrations: {
        Row: {
          executed_at: string | null
          hash: string
          id: number
          name: string
        }
        Insert: {
          executed_at?: string | null
          hash: string
          id: number
          name: string
        }
        Update: {
          executed_at?: string | null
          hash?: string
          id?: number
          name?: string
        }
        Relationships: []
      }
      objects: {
        Row: {
          bucket_id: string | null
          created_at: string | null
          id: string
          last_accessed_at: string | null
          metadata: Json | null
          name: string | null
          owner: string | null
          owner_id: string | null
          path_tokens: string[] | null
          updated_at: string | null
          user_metadata: Json | null
          version: string | null
        }
        Insert: {
          bucket_id?: string | null
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          metadata?: Json | null
          name?: string | null
          owner?: string | null
          owner_id?: string | null
          path_tokens?: string[] | null
          updated_at?: string | null
          user_metadata?: Json | null
          version?: string | null
        }
        Update: {
          bucket_id?: string | null
          created_at?: string | null
          id?: string
          last_accessed_at?: string | null
          metadata?: Json | null
          name?: string | null
          owner?: string | null
          owner_id?: string | null
          path_tokens?: string[] | null
          updated_at?: string | null
          user_metadata?: Json | null
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "objects_bucketId_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
        ]
      }
      s3_multipart_uploads: {
        Row: {
          bucket_id: string
          created_at: string
          id: string
          in_progress_size: number
          key: string
          metadata: Json | null
          owner_id: string | null
          upload_signature: string
          user_metadata: Json | null
          version: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          id: string
          in_progress_size?: number
          key: string
          metadata?: Json | null
          owner_id?: string | null
          upload_signature: string
          user_metadata?: Json | null
          version: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          id?: string
          in_progress_size?: number
          key?: string
          metadata?: Json | null
          owner_id?: string | null
          upload_signature?: string
          user_metadata?: Json | null
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
        ]
      }
      s3_multipart_uploads_parts: {
        Row: {
          bucket_id: string
          created_at: string
          etag: string
          id: string
          key: string
          owner_id: string | null
          part_number: number
          size: number
          upload_id: string
          version: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          etag: string
          id?: string
          key: string
          owner_id?: string | null
          part_number: number
          size?: number
          upload_id: string
          version: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          etag?: string
          id?: string
          key?: string
          owner_id?: string | null
          part_number?: number
          size?: number
          upload_id?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "s3_multipart_uploads_parts_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "s3_multipart_uploads_parts_upload_id_fkey"
            columns: ["upload_id"]
            isOneToOne: false
            referencedRelation: "s3_multipart_uploads"
            referencedColumns: ["id"]
          },
        ]
      }
      vector_indexes: {
        Row: {
          bucket_id: string
          created_at: string
          data_type: string
          dimension: number
          distance_metric: string
          id: string
          metadata_configuration: Json | null
          name: string
          updated_at: string
        }
        Insert: {
          bucket_id: string
          created_at?: string
          data_type: string
          dimension: number
          distance_metric: string
          id?: string
          metadata_configuration?: Json | null
          name: string
          updated_at?: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          data_type?: string
          dimension?: number
          distance_metric?: string
          id?: string
          metadata_configuration?: Json | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vector_indexes_bucket_id_fkey"
            columns: ["bucket_id"]
            isOneToOne: false
            referencedRelation: "buckets_vectors"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allow_any_operation: {
        Args: { expected_operations: string[] }
        Returns: boolean
      }
      allow_only_operation: {
        Args: { expected_operation: string }
        Returns: boolean
      }
      can_insert_object: {
        Args: { bucketid: string; metadata: Json; name: string; owner: string }
        Returns: undefined
      }
      extension: { Args: { name: string }; Returns: string }
      filename: { Args: { name: string }; Returns: string }
      foldername: { Args: { name: string }; Returns: string[] }
      get_common_prefix: {
        Args: { p_delimiter: string; p_key: string; p_prefix: string }
        Returns: string
      }
      get_size_by_bucket: {
        Args: never
        Returns: {
          bucket_id: string
          size: number
        }[]
      }
      list_multipart_uploads_with_delimiter: {
        Args: {
          bucket_id: string
          delimiter_param: string
          max_keys?: number
          next_key_token?: string
          next_upload_token?: string
          prefix_param: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
        }[]
      }
      list_objects_with_delimiter: {
        Args: {
          _bucket_id: string
          delimiter_param: string
          max_keys?: number
          next_token?: string
          prefix_param: string
          sort_order?: string
          start_after?: string
        }
        Returns: {
          created_at: string
          id: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      operation: { Args: never; Returns: string }
      search: {
        Args: {
          bucketname: string
          levels?: number
          limits?: number
          offsets?: number
          prefix: string
          search?: string
          sortcolumn?: string
          sortorder?: string
        }
        Returns: {
          created_at: string
          id: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      search_by_timestamp: {
        Args: {
          p_bucket_id: string
          p_level: number
          p_limit: number
          p_prefix: string
          p_sort_column: string
          p_sort_column_after: string
          p_sort_order: string
          p_start_after: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
      search_v2: {
        Args: {
          bucket_name: string
          levels?: number
          limits?: number
          prefix: string
          sort_column?: string
          sort_column_after?: string
          sort_order?: string
          start_after?: string
        }
        Returns: {
          created_at: string
          id: string
          key: string
          last_accessed_at: string
          metadata: Json
          name: string
          updated_at: string
        }[]
      }
    }
    Enums: {
      buckettype: "STANDARD" | "ANALYTICS" | "VECTOR"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      book_status: ["read", "reading", "want_to_read", "to_buy"],
    },
  },
  storage: {
    Enums: {
      buckettype: ["STANDARD", "ANALYTICS", "VECTOR"],
    },
  },
} as const
