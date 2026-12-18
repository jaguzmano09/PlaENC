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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      whatsapp_connections: {
        Row: { user_id: string; sender_hash: string; linked_at: string; consented_at: string | null; consent_version: string | null }
        Insert: { user_id: string; sender_hash: string; linked_at?: string; consented_at?: string | null; consent_version?: string | null }
        Update: { user_id?: string; sender_hash?: string; linked_at?: string; consented_at?: string | null; consent_version?: string | null }
        Relationships: []
      }
      whatsapp_link_challenges: {
        Row: { user_id: string; code_hash: string; created_at: string; expires_at: string; attempts: number; consent_version: string | null }
        Insert: { user_id: string; code_hash: string; created_at?: string; expires_at: string; attempts?: number; consent_version?: string | null }
        Update: { user_id?: string; code_hash?: string; created_at?: string; expires_at?: string; attempts?: number; consent_version?: string | null }
        Relationships: []
      }
      whatsapp_link_attempts: {
        Row: { sender_hash: string; window_started_at: string; attempts: number; expires_at: string }
        Insert: { sender_hash: string; window_started_at?: string; attempts?: number; expires_at: string }
        Update: { sender_hash?: string; window_started_at?: string; attempts?: number; expires_at?: string }
        Relationships: []
      }
      whatsapp_conversations: {
        Row: { user_id: string; state: Json; updated_at: string; expires_at: string }
        Insert: { user_id: string; state: Json; updated_at?: string; expires_at: string }
        Update: { user_id?: string; state?: Json; updated_at?: string; expires_at?: string }
        Relationships: []
      }
      whatsapp_webhook_events: {
        Row: { provider_message_id: string; user_id: string | null; processed_at: string | null; claimed_at: string | null; created_at: string; expires_at: string }
        Insert: { provider_message_id: string; user_id?: string | null; processed_at?: string | null; claimed_at?: string | null; created_at?: string; expires_at?: string }
        Update: { provider_message_id?: string; user_id?: string | null; processed_at?: string | null; claimed_at?: string | null; created_at?: string; expires_at?: string }
        Relationships: []
      }
      whatsapp_monthly_usage: {
        Row: { phone_number_id: string; month_start: string; messages_sent: number; warning_sent: boolean; updated_at: string }
        Insert: { phone_number_id: string; month_start: string; messages_sent?: number; warning_sent?: boolean; updated_at?: string }
        Update: { phone_number_id?: string; month_start?: string; messages_sent?: number; warning_sent?: boolean; updated_at?: string }
        Relationships: []
      }
      telegram_connections: {
        Row: { user_id: string; chat_hash: string; linked_at: string; consented_at: string; consent_version: string; income_consent_version: string | null; income_consented_at: string | null }
        Insert: { user_id: string; chat_hash: string; linked_at?: string; consented_at: string; consent_version: string; income_consent_version?: string | null; income_consented_at?: string | null }
        Update: { user_id?: string; chat_hash?: string; linked_at?: string; consented_at?: string; consent_version?: string; income_consent_version?: string | null; income_consented_at?: string | null }
        Relationships: []
      }
      telegram_link_challenges: {
        Row: { user_id: string; code_hash: string; consent_version: string; created_at: string; expires_at: string }
        Insert: { user_id: string; code_hash: string; consent_version: string; created_at?: string; expires_at: string }
        Update: { user_id?: string; code_hash?: string; consent_version?: string; created_at?: string; expires_at?: string }
        Relationships: []
      }
      telegram_link_attempts: {
        Row: { chat_hash: string; attempts: number; expires_at: string }
        Insert: { chat_hash: string; attempts?: number; expires_at: string }
        Update: { chat_hash?: string; attempts?: number; expires_at?: string }
        Relationships: []
      }
      telegram_conversations: {
        Row: { user_id: string; state: Json; updated_at: string; expires_at: string }
        Insert: { user_id: string; state: Json; updated_at?: string; expires_at: string }
        Update: { user_id?: string; state?: Json; updated_at?: string; expires_at?: string }
        Relationships: []
      }
      telegram_webhook_events: {
        Row: { update_id: string; user_id: string | null; claimed_at: string | null; processed_at: string | null; created_at: string; expires_at: string; reply_envelope: string | null }
        Insert: { update_id: string; user_id?: string | null; claimed_at?: string | null; processed_at?: string | null; created_at?: string; expires_at?: string; reply_envelope?: string | null }
        Update: { update_id?: string; user_id?: string | null; claimed_at?: string | null; processed_at?: string | null; created_at?: string; expires_at?: string; reply_envelope?: string | null }
        Relationships: []
      }
      account_deletion_jobs: {
        Row: { started_at: string; status: string; user_id: string }
        Insert: { started_at?: string; status: string; user_id: string }
        Update: { started_at?: string; status?: string; user_id?: string }
        Relationships: []
      }
      accounts: {
        Row: {
          category_id: string | null
          created_at: string
          currency_code: string
          has_wallets: boolean
          id: string
          is_active: boolean
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          category_id?: string | null
          created_at?: string
          currency_code?: string
          has_wallets?: boolean
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          category_id?: string | null
          created_at?: string
          currency_code?: string
          has_wallets?: boolean
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      budget_rollover_reviews: {
        Row: {
          account_id: string | null
          amount: number
          category_id: string | null
          created_at: string
          id: string
          source_budget_id: string
          source_period_month: string
          status: string
          target_period_month: string
          updated_at: string
          user_id: string
          wallet_id: string | null
        }
        Insert: {
          account_id?: string | null
          amount?: number
          category_id?: string | null
          created_at?: string
          id?: string
          source_budget_id: string
          source_period_month: string
          status?: string
          target_period_month: string
          updated_at?: string
          user_id: string
          wallet_id?: string | null
        }
        Update: {
          account_id?: string | null
          amount?: number
          category_id?: string | null
          created_at?: string
          id?: string
          source_budget_id?: string
          source_period_month?: string
          status?: string
          target_period_month?: string
          updated_at?: string
          user_id?: string
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "budget_rollover_reviews_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_rollover_reviews_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_rollover_reviews_source_budget_id_fkey"
            columns: ["source_budget_id"]
            isOneToOne: false
            referencedRelation: "wallet_budgets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "budget_rollover_reviews_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      destination_preferences: {
        Row: { user_id: string; pattern_key: string; destination: string | null; paused: boolean }
        Insert: { user_id: string; pattern_key: string; destination?: string | null; paused?: boolean }
        Update: { destination?: string | null; paused?: boolean }
        Relationships: []
      }
      categorization_rules: {
        Row: {
          account_id: string | null
          category_id: string
          created_at: string
          id: string
          is_active: boolean
          last_used_at: string | null
          match_type: Database["public"]["Enums"]["rule_match_type"]
          pattern: string
          priority: number
          source: string
          times_used: number
          updated_at: string
          user_id: string
          wallet_id: string | null
        }
        Insert: {
          account_id?: string | null
          category_id: string
          created_at?: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          match_type?: Database["public"]["Enums"]["rule_match_type"]
          pattern: string
          priority?: number
          source?: string
          times_used?: number
          updated_at?: string
          user_id: string
          wallet_id?: string | null
        }
        Update: {
          account_id?: string | null
          category_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          last_used_at?: string | null
          match_type?: Database["public"]["Enums"]["rule_match_type"]
          pattern?: string
          priority?: number
          source?: string
          times_used?: number
          updated_at?: string
          user_id?: string
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "categorization_rules_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categorization_rules_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categorization_rules_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      category_budgets: {
        Row: {
          alert_threshold_percent: number | null
          amount: number
          category_id: string
          created_at: string
          id: string
          period_month: string
          rollover_amount: number
          updated_at: string
          user_id: string
        }
        Insert: {
          alert_threshold_percent?: number | null
          amount: number
          category_id: string
          created_at?: string
          id?: string
          period_month: string
          rollover_amount?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          alert_threshold_percent?: number | null
          amount?: number
          category_id?: string
          created_at?: string
          id?: string
          period_month?: string
          rollover_amount?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "category_budgets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      document_versions: {
        Row: {
          created_at: string
          document_key: string
          id: string
          is_active: boolean
          public_path: string
          published_at: string
          version: string
        }
        Insert: {
          created_at?: string
          document_key: string
          id?: string
          is_active?: boolean
          public_path: string
          published_at?: string
          version: string
        }
        Update: {
          created_at?: string
          document_key?: string
          id?: string
          is_active?: boolean
          public_path?: string
          published_at?: string
          version?: string
        }
        Relationships: []
      }
      duplicate_review_log: {
        Row: {
          id: string
          matched_transaction_id: string | null
          reviewed_at: string
          transaction_id: string
          user_id: string
          was_duplicate: boolean
        }
        Insert: {
          id?: string
          matched_transaction_id?: string | null
          reviewed_at?: string
          transaction_id: string
          user_id: string
          was_duplicate: boolean
        }
        Update: {
          id?: string
          matched_transaction_id?: string | null
          reviewed_at?: string
          transaction_id?: string
          user_id?: string
          was_duplicate?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "duplicate_review_log_matched_transaction_id_fkey"
            columns: ["matched_transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplicate_review_log_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      email_sources: {
        Row: {
          account_id: string
          created_at: string
          email_address: string
          id: string
          is_active: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          created_at?: string
          email_address: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          created_at?: string
          email_address?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_sources_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      gmail_connections: {
        Row: {
          access_token: string | null
          created_at: string
          gmail_history_id: string | null
          id: string
          is_active: boolean
          refresh_token: string
          token_expires_at: string | null
          updated_at: string
          user_id: string
          watch_expiration: string | null
        }
        Insert: {
          access_token?: string | null
          created_at?: string
          gmail_history_id?: string | null
          id?: string
          is_active?: boolean
          refresh_token: string
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
          watch_expiration?: string | null
        }
        Update: {
          access_token?: string | null
          created_at?: string
          gmail_history_id?: string | null
          id?: string
          is_active?: boolean
          refresh_token?: string
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
          watch_expiration?: string | null
        }
        Relationships: []
      }
      price_history: {
        Row: {
          created_at: string
          id: string
          list_id: string | null
          list_item_id: string | null
          name: string
          name_key: string
          observed_on: string
          purchase_draft_id: string | null
          source: string
          store_id: string | null
          unit: string
          unit_price: number
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          list_id?: string | null
          list_item_id?: string | null
          name: string
          name_key: string
          observed_on: string
          purchase_draft_id?: string | null
          source?: string
          store_id?: string | null
          unit: string
          unit_price: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          list_id?: string | null
          list_item_id?: string | null
          name?: string
          name_key?: string
          observed_on?: string
          purchase_draft_id?: string | null
          source?: string
          store_id?: string | null
          unit?: string
          unit_price?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_history_owner_draft_fkey"
            columns: ["user_id", "purchase_draft_id"]
            isOneToOne: false
            referencedRelation: "shopping_purchase_drafts"
            referencedColumns: ["user_id", "id"]
          },
          {
            foreignKeyName: "price_history_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "shopping_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_list_item_id_fkey"
            columns: ["list_item_id"]
            isOneToOne: false
            referencedRelation: "shopping_list_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "price_history_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      product_events: {
        Row: {
          created_at: string
          event_name: string
          id: string
          occurred_at: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          event_name: string
          id?: string
          occurred_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          event_name?: string
          id?: string
          occurred_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      shopping_list_items: {
        Row: {
          actual_unit_price: number | null
          created_at: string
          estimated_unit_price: number | null
          group_name: string | null
          id: string
          is_checked: boolean
          list_id: string
          name: string
          name_key: string
          notes: string | null
          position: number
          quantity: number
          unit: string
          updated_at: string
          user_id: string
        }
        Insert: {
          actual_unit_price?: number | null
          created_at?: string
          estimated_unit_price?: number | null
          group_name?: string | null
          id?: string
          is_checked?: boolean
          list_id: string
          name: string
          name_key: string
          notes?: string | null
          position?: number
          quantity?: number
          unit?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          actual_unit_price?: number | null
          created_at?: string
          estimated_unit_price?: number | null
          group_name?: string | null
          id?: string
          is_checked?: boolean
          list_id?: string
          name?: string
          name_key?: string
          notes?: string | null
          position?: number
          quantity?: number
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_list_items_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "shopping_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_lists: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          name: string
          status: string
          store_id: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          name: string
          status?: string
          store_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          name?: string
          status?: string
          store_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_lists_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_purchase_draft_lines: {
        Row: {
          actual_unit_price: number
          created_at: string
          draft_id: string
          id: string
          item_id: string
          list_id: string
          name: string
          quantity: number
          unit: string
        }
        Insert: {
          actual_unit_price: number
          created_at?: string
          draft_id: string
          id?: string
          item_id: string
          list_id: string
          name: string
          quantity: number
          unit: string
        }
        Update: {
          actual_unit_price?: number
          created_at?: string
          draft_id?: string
          id?: string
          item_id?: string
          list_id?: string
          name?: string
          quantity?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_purchase_draft_lines_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "shopping_purchase_drafts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_purchase_draft_lines_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "shopping_list_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_purchase_draft_lines_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "shopping_lists"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_purchase_drafts: {
        Row: {
          confirmed_at: string | null
          created_at: string
          description: string
          id: string
          status: string
          transaction_id: string | null
          user_id: string
        }
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          description: string
          id?: string
          status?: string
          transaction_id?: string | null
          user_id: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          description?: string
          id?: string
          status?: string
          transaction_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_purchase_drafts_transaction_id_fkey"
            columns: ["transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          name_key: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          name_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          name_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      recurring_obligations: {
        Row: { archived_at: string | null; created_at: string; currency_code: string; description: string | null; end_date: string | null; expected_amount: number | null; expected_amount_kind: string; id: string; interval_days: number | null; name: string; paused_at: string | null; recurrence: string; start_date: string; updated_at: string; user_id: string }
        Insert: { archived_at?: string | null; created_at?: string; currency_code?: string; description?: string | null; end_date?: string | null; expected_amount?: number | null; expected_amount_kind?: string; id?: string; interval_days?: number | null; name: string; paused_at?: string | null; recurrence: string; start_date: string; updated_at?: string; user_id: string }
        Update: { archived_at?: string | null; created_at?: string; currency_code?: string; description?: string | null; end_date?: string | null; expected_amount?: number | null; expected_amount_kind?: string; id?: string; interval_days?: number | null; name?: string; paused_at?: string | null; recurrence?: string; start_date?: string; updated_at?: string; user_id?: string }
        Relationships: []
      }
      portfolio_manual_activity: {
        Row: { position_id: string | null; sold_cost: number | null; id: string; user_id: string; broker_name: string; asset_name: string; occurred_at: string; movement_type: string; amount: number; quantity: number | null; currency_code: string }
        Insert: { sold_cost?: number | null; id?: string; user_id: string; broker_name: string; asset_name: string; occurred_at: string; movement_type: string; amount: number; quantity: number | null; currency_code: string }
        Update: never
        Relationships: []
      }
      portfolio_positions: {
        Row: { fund_units_estimated: boolean; pricing_key: string | null; fund_units: number | null; price_checked_at: string | null; asset_name: string; asset_type: string; broker_name: string; change_compared_at: string | null; change_pct: number | null; contribution_date: string | null; cost_basis: number; created_at: string; currency_code: string; current_value: number | null; id: string; notes: string | null; quantity: number; ticker: string | null; updated_at: string; user_id: string; valued_at: string | null }
        Insert: { fund_units_estimated?: boolean; pricing_key?: string | null; fund_units?: number | null; price_checked_at?: string | null; asset_name: string; asset_type: string; broker_name: string; change_compared_at?: string | null; change_pct?: number | null; contribution_date?: string | null; cost_basis: number; created_at?: string; currency_code: string; current_value?: number | null; id?: string; notes?: string | null; quantity: number; ticker?: string | null; updated_at?: string; user_id: string; valued_at?: string | null }
        Update: { fund_units_estimated?: boolean; pricing_key?: string | null; fund_units?: number | null; price_checked_at?: string | null; asset_name?: string; asset_type?: string; broker_name?: string; change_compared_at?: string | null; change_pct?: number | null; contribution_date?: string | null; cost_basis?: number; created_at?: string; currency_code?: string; current_value?: number | null; id?: string; notes?: string | null; quantity?: number; ticker?: string | null; updated_at?: string; user_id?: string; valued_at?: string | null }
        Relationships: []
      }
      portfolio_provider_movements: {
        Row: { amount: number | null; asset_name: string | null; broker_name: string; connection_id: string; created_at: string; currency_code: string; external_movement_id: string; id: string; imported_at: string; occurred_at: string; provider: string; quantity: number | null; ticker: string | null; user_id: string; movement_type: string }
        Insert: { amount?: number | null; asset_name?: string | null; broker_name?: string; connection_id: string; created_at?: string; currency_code: string; external_movement_id: string; id?: string; imported_at?: string; occurred_at: string; provider?: string; quantity?: number | null; ticker?: string | null; user_id: string; movement_type: string }
        Update: { amount?: number | null; asset_name?: string | null; broker_name?: string; connection_id?: string; created_at?: string; currency_code?: string; external_movement_id?: string; id?: string; imported_at?: string; occurred_at?: string; provider?: string; quantity?: number | null; ticker?: string | null; user_id?: string; movement_type?: string }
        Relationships: []
      }
      portfolio_snapshots: {
        Row: { broker_name: string; captured_at: string; connection_id: string; id: string; provider: string; user_id: string }
        Insert: { broker_name?: string; captured_at?: string; connection_id: string; id?: string; provider: string; user_id: string }
        Update: { broker_name?: string; captured_at?: string; connection_id?: string; id?: string; provider?: string; user_id?: string }
        Relationships: []
      }
      portfolio_snapshot_positions: {
        Row: { asset_name: string; asset_type: string; change_compared_at: string | null; change_pct: number | null; cost_basis: number | null; created_at: string; currency_code: string; current_value: number | null; id: string; market_open: boolean | null; price_source: string | null; provider_asset_id: string; quantity: number; quote_delayed: boolean | null; quoted_at: string | null; snapshot_id: string; ticker: string | null; unit_price: number | null; user_id: string }
        Insert: { asset_name: string; asset_type: string; change_compared_at?: string | null; change_pct?: number | null; cost_basis?: number | null; created_at?: string; currency_code: string; current_value?: number | null; id?: string; market_open?: boolean | null; price_source?: string | null; provider_asset_id: string; quantity: number; quote_delayed?: boolean | null; quoted_at?: string | null; snapshot_id: string; ticker?: string | null; unit_price?: number | null; user_id: string }
        Update: { asset_name?: string; asset_type?: string; change_compared_at?: string | null; change_pct?: number | null; cost_basis?: number | null; created_at?: string; currency_code?: string; current_value?: number | null; id?: string; market_open?: boolean | null; price_source?: string | null; provider_asset_id?: string; quantity?: number; quote_delayed?: boolean | null; quoted_at?: string | null; snapshot_id?: string; ticker?: string | null; unit_price?: number | null; user_id?: string }
        Relationships: []
      }
      portfolio_provider_connections: {
        Row: { broker_name: string; connected_at: string; consecutive_failures: number; granted_scopes: string[]; id: string; last_error_code: string | null; last_success_at: string | null; last_sync_at: string | null; provider: string; sync_lock_token: string | null; sync_locked_until: string | null; token_ciphertext: string; token_key_version: number; updated_at: string; user_id: string }
        Insert: { broker_name?: string; connected_at?: string; consecutive_failures?: number; granted_scopes: string[]; id?: string; last_error_code?: string | null; last_success_at?: string | null; last_sync_at?: string | null; provider?: string; sync_lock_token?: string | null; sync_locked_until?: string | null; token_ciphertext: string; token_key_version?: number; updated_at?: string; user_id: string }
        Update: { broker_name?: string; connected_at?: string; consecutive_failures?: number; granted_scopes?: string[]; id?: string; last_error_code?: string | null; last_success_at?: string | null; last_sync_at?: string | null; provider?: string; sync_lock_token?: string | null; sync_locked_until?: string | null; token_ciphertext?: string; token_key_version?: number; updated_at?: string; user_id?: string }
        Relationships: []
      }
      support_requests: {
        Row: { admin_response: string | null; created_at: string; id: string; message: string; request_type: string; responded_at: string | null; status: string; subject: string; updated_at: string; user_id: string }
        Insert: { admin_response?: string | null; created_at?: string; id?: string; message: string; request_type: string; responded_at?: string | null; status?: string; subject: string; updated_at?: string; user_id: string }
        Update: { admin_response?: string | null; created_at?: string; id?: string; message?: string; request_type?: string; responded_at?: string | null; status?: string; subject?: string; updated_at?: string; user_id?: string }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string
          ai_confidence: number | null
          amount: number
          category_id: string | null
          created_at: string
          description: string | null
          destination_account_id: string | null
          destination_amount: number | null
          destination_cop_rate: number | null
          destination_cop_rate_date: string | null
          destination_cop_rate_source: string | null
          destination_category_id: string | null
          destination_wallet_id: string | null
          external_reference: string | null
          id: string
          is_necessary: boolean | null
          month: string | null
          occurred_at: string
          recurring_due_date: string | null
          recurring_obligation_id: string | null
          raw_data: Json | null
          savings_operation: string | null
          source_cop_rate: number | null
          source_cop_rate_date: string | null
          source_cop_rate_source: string | null
          source: Database["public"]["Enums"]["transaction_source"]
          status: Database["public"]["Enums"]["transaction_status"]
          submission_id: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at: string
          user_id: string
          wallet_id: string | null
        }
        Insert: {
          account_id: string
          ai_confidence?: number | null
          amount: number
          category_id?: string | null
          created_at?: string
          description?: string | null
          destination_account_id?: string | null
          destination_amount?: number | null
          destination_cop_rate?: number | null
          destination_cop_rate_date?: string | null
          destination_cop_rate_source?: string | null
          destination_category_id?: string | null
          destination_wallet_id?: string | null
          external_reference?: string | null
          id?: string
          is_necessary?: boolean | null
          month?: string | null
          occurred_at: string
          recurring_due_date?: string | null
          recurring_obligation_id?: string | null
          raw_data?: Json | null
          savings_operation?: string | null
          source_cop_rate?: number | null
          source_cop_rate_date?: string | null
          source_cop_rate_source?: string | null
          source?: Database["public"]["Enums"]["transaction_source"]
          status: Database["public"]["Enums"]["transaction_status"]
          submission_id?: string | null
          type: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id: string
          wallet_id?: string | null
        }
        Update: {
          account_id?: string
          ai_confidence?: number | null
          amount?: number
          category_id?: string | null
          created_at?: string
          description?: string | null
          destination_account_id?: string | null
          destination_amount?: number | null
          destination_cop_rate?: number | null
          destination_cop_rate_date?: string | null
          destination_cop_rate_source?: string | null
          destination_category_id?: string | null
          destination_wallet_id?: string | null
          external_reference?: string | null
          id?: string
          is_necessary?: boolean | null
          month?: string | null
          occurred_at?: string
          recurring_due_date?: string | null
          recurring_obligation_id?: string | null
          raw_data?: Json | null
          savings_operation?: string | null
          source_cop_rate?: number | null
          source_cop_rate_date?: string | null
          source_cop_rate_source?: string | null
          source?: Database["public"]["Enums"]["transaction_source"]
          status?: Database["public"]["Enums"]["transaction_status"]
          submission_id?: string | null
          type?: Database["public"]["Enums"]["transaction_type"]
          updated_at?: string
          user_id?: string
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_destination_account_id_fkey"
            columns: ["destination_account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_destination_category_id_fkey"
            columns: ["destination_category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_destination_wallet_id_fkey"
            columns: ["destination_wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_document_acceptances: {
        Row: {
          acceptance_source: string
          accepted_at: string
          created_at: string
          document_version_id: string
          id: string
          user_id: string
        }
        Insert: {
          acceptance_source?: string
          accepted_at?: string
          created_at?: string
          document_version_id: string
          id?: string
          user_id: string
        }
        Update: {
          acceptance_source?: string
          accepted_at?: string
          created_at?: string
          document_version_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_document_acceptances_document_version_id_fkey"
            columns: ["document_version_id"]
            isOneToOne: false
            referencedRelation: "document_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      user_guides: {
        Row: { user_id: string; route: string; step: number; seen: boolean; dismissed: boolean; updated_at: string }
        Insert: { user_id: string; route: string; step?: number; seen?: boolean; dismissed?: boolean; updated_at?: string }
        Update: { user_id?: string; route?: string; step?: number; seen?: boolean; dismissed?: boolean; updated_at?: string }
        Relationships: []
      }
      user_profiles: {
        Row: {
          created_at: string
          role: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      wallet_budgets: {
        Row: {
          account_id: string | null
          alert_threshold_percent: number | null
          assigned_amount: number
          created_at: string
          id: string
          period_month: string
          rollover_amount: number
          total_budget: number | null
          updated_at: string
          user_id: string
          wallet_id: string | null
        }
        Insert: {
          account_id?: string | null
          alert_threshold_percent?: number | null
          assigned_amount?: number
          created_at?: string
          id?: string
          period_month: string
          rollover_amount?: number
          total_budget?: number | null
          updated_at?: string
          user_id: string
          wallet_id?: string | null
        }
        Update: {
          account_id?: string | null
          alert_threshold_percent?: number | null
          assigned_amount?: number
          created_at?: string
          id?: string
          period_month?: string
          rollover_amount?: number
          total_budget?: number | null
          updated_at?: string
          user_id?: string
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "wallet_budgets_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallet_budgets_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      wallets: {
        Row: {
          account_id: string
          category_id: string | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          account_id: string
          category_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          account_id?: string
          category_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wallets_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wallets_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      yield_configs: {
        Row: {
          account_id: string | null
          created_at: string
          id: string
          is_active: boolean
          start_date: string
          updated_at: string
          user_id: string
          wallet_id: string | null
        }
        Insert: {
          account_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          start_date: string
          updated_at?: string
          user_id: string
          wallet_id?: string | null
        }
        Update: {
          account_id?: string | null
          created_at?: string
          id?: string
          is_active?: boolean
          start_date?: string
          updated_at?: string
          user_id?: string
          wallet_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "yield_configs_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "yield_configs_wallet_id_fkey"
            columns: ["wallet_id"]
            isOneToOne: false
            referencedRelation: "wallets"
            referencedColumns: ["id"]
          },
        ]
      }
      yield_rates: {
        Row: {
          config_id: string
          created_at: string
          ea_percent: number
          id: string
          user_id: string
          valid_from: string
        }
        Insert: {
          config_id: string
          created_at?: string
          ea_percent: number
          id?: string
          user_id: string
          valid_from: string
        }
        Update: {
          config_id?: string
          created_at?: string
          ea_percent?: number
          id?: string
          user_id?: string
          valid_from?: string
        }
        Relationships: [
          {
            foreignKeyName: "yield_rates_config_id_fkey"
            columns: ["config_id"]
            isOneToOne: false
            referencedRelation: "yield_configs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_manual_portfolio_trade: { Args: { p_request_id: string; p_position_id: string; p_version: string; p_type: string; p_date: string; p_amount: number; p_quantity: number }; Returns: undefined }
      create_whatsapp_link_challenge: { Args: { p_code_hash: string; p_consent_version: string; p_expires_at: string; p_user_id: string }; Returns: boolean }
      record_whatsapp_link_attempt: { Args: { p_sender_hash: string }; Returns: { allowed: boolean; attempts: number }[] }
      consume_whatsapp_link_challenge: { Args: { p_code_hash: string; p_provider_message_id: string; p_sender_hash: string }; Returns: string }
      unlink_whatsapp_number: { Args: { p_user_id: string }; Returns: boolean }
      portfolio_journal_totals: {
        Args: Record<PropertyKey, never>
        Returns: { currency_code: string; sales: number; priced_sales: number; gross: number | null; dividends: number; fees: number }[]
      }
      apply_monthly_rollovers: { Args: { p_rollovers: Json; p_source_month: string; p_target_month: string }; Returns: undefined }
      assign_rollover_category: { Args: { p_category_id: string; p_review_id: string }; Returns: undefined }
      prepare_account_deletion: { Args: { p_user_id: string }; Returns: undefined }
      consume_ocr_quota: { Args: Record<PropertyKey, never>; Returns: boolean }
      accept_current_documents: { Args: never; Returns: undefined }
      admin_product_event_metrics: {
        Args: { p_since?: string }
        Returns: {
          event_count: number
          event_name: string
          unique_users: number
        }[]
      }
      admin_reply_support_request: { Args: { p_request_id: string; p_response: string; p_status: string }; Returns: boolean }
      admin_support_requests: {
        Args: never
        Returns: { admin_response: string | null; created_at: string; id: string; message: string; request_type: string; responded_at: string | null; status: string; subject: string; updated_at: string; user_id: string }[]
      }
      complete_shopping_list: {
        Args: { p_list_id: string; p_observed_on?: string }
        Returns: undefined
      }
      get_transaction_location_status: {
        Args: { p_period_month: string }
        Returns: {
          account_id: string
          account_name: string
          assigned_amount: number
          available_amount: number
          budget_assigned: boolean
          category_id: string | null
          category_name: string | null
          location_id: string
          location_name: string
          location_type: string
          rollover_amount: number
          spent: number
          transfer_in: number
          transfer_out: number
        }[]
      }
      get_month_location_categories: {
        Args: { p_period_month: string }
        Returns: { account_id: string; category_id: string | null; location_id: string; location_type: string }[]
      }
      get_month_location_categories_for_rollover: {
        Args: { p_period_month: string }
        Returns: { category_id: string | null; location_id: string; location_type: string; user_id: string }[]
      }
      confirm_shopping_purchase: {
        Args: {
          p_account_id: string
          p_category_id: string
          p_description: string
          p_draft_id: string
          p_is_necessary: boolean
          p_occurred_at: string
          p_submission_id: string
          p_wallet_id: string
        }
        Returns: string
      }
      create_shopping_purchase_draft: {
        Args: { p_list_ids: string[] }
        Returns: string
      }
      record_product_event: {
        Args: { p_event_name: string }
        Returns: undefined
      }
      list_my_support_requests: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: { admin_response: string | null; created_at: string; id: string; message: string; request_type: string; responded_at: string | null; status: string; subject: string; updated_at: string }[]
      }
      reopen_shopping_list: { Args: { p_list_id: string }; Returns: undefined }
      submit_support_request: { Args: { p_message: string; p_request_type: string; p_subject: string }; Returns: string }
      export_my_product_events: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: { event_name: string; occurred_at: string }[]
      }
      get_effective_location_category: { Args: { p_user_id: string; p_account_id: string; p_wallet_id: string | null; p_period_month: string }; Returns: string | null }
      claim_whatsapp_webhook_event: { Args: { p_provider_message_id: string }; Returns: boolean }
      confirm_whatsapp_expense: {
        Args: { p_user_id: string; p_sender_hash: string; p_provider_message_id: string; p_submission_id: string; p_occurred_at: string; p_amount: number; p_description: string; p_account_id: string; p_wallet_id: string | null; p_category_id: string }
        Returns: { already_confirmed: boolean; transaction_id: string }[]
      }
      try_claim_portfolio_sync: { Args: { p_connection_id: string; p_lock_token: string; p_force?: boolean; p_min_interval_seconds?: number; p_lease_seconds?: number }; Returns: boolean }
      finish_portfolio_sync: { Args: { p_connection_id: string; p_lock_token: string; p_succeeded: boolean; p_error_code?: string | null }; Returns: boolean }
      admin_portfolio_sync_health: { Args: never; Returns: { privacy_threshold_met: boolean; connections: number | null; connected_people: number | null; successful_24h: number | null; failing: number | null; stale_48h: number | null }[] }
      reserve_whatsapp_outbound_message: { Args: { p_phone_number_id: string; p_month_start: string }; Returns: { allowed: boolean; messages_sent: number; warning_due: boolean }[] }
      create_telegram_link_challenge: { Args: { p_user_id: string; p_code_hash: string; p_expires_at: string; p_consent_version: string }; Returns: boolean }
      record_telegram_link_attempt: { Args: { p_chat_hash: string }; Returns: { allowed: boolean; attempts: number }[] }
      consume_telegram_link_challenge: { Args: { p_code_hash: string; p_chat_hash: string; p_update_id: string }; Returns: string }
      claim_telegram_webhook_event: { Args: { p_update_id: string }; Returns: boolean }
      save_telegram_webhook_reply: { Args: { p_update_id: string; p_user_id: string | null; p_conversation_state: Json | null; p_conversation_expires_at: string | null; p_reply_envelope: string }; Returns: boolean }
      confirm_telegram_expense: { Args: { p_user_id: string; p_chat_hash: string; p_update_id: string; p_submission_id: string; p_occurred_at: string; p_amount: number; p_description: string; p_account_id: string; p_wallet_id: string | null; p_category_id: string; p_reply_envelope: string; p_source_cop_rate?: number | null; p_source_cop_rate_date?: string | null; p_source_cop_rate_source?: string | null }; Returns: { transaction_id: string; already_confirmed: boolean }[] }
      confirm_telegram_income: { Args: { p_user_id: string; p_chat_hash: string; p_update_id: string; p_submission_id: string; p_occurred_at: string; p_amount: number; p_description: string; p_account_id: string; p_wallet_id: string | null; p_category_id: string; p_reply_envelope: string; p_source_cop_rate?: number | null; p_source_cop_rate_date?: string | null; p_source_cop_rate_source?: string | null }; Returns: { transaction_id: string; already_confirmed: boolean }[] }
      confirm_telegram_expense_encrypted: { Args: Database['public']['Functions']['confirm_telegram_expense']['Args'] & { p_revealed_draft: string }; Returns: { transaction_id: string; already_confirmed: boolean }[] }
      confirm_telegram_income_encrypted: { Args: Database['public']['Functions']['confirm_telegram_income']['Args'] & { p_revealed_draft: string }; Returns: { transaction_id: string; already_confirmed: boolean }[] }
      unlink_telegram_chat: { Args: { p_user_id: string }; Returns: boolean }
      record_telegram_consent: { Args: { p_user_id: string; p_code_hash: string; p_consent_version: string; p_expires_at: string }; Returns: boolean }
      link_telegram_account: { Args: { p_user_id: string; p_chat_hash: string }; Returns: string }
      link_telegram_account_by_token: { Args: { p_token_hash: string; p_chat_hash: string }; Returns: string }
      cleanup_expired_telegram_data: { Args: never; Returns: undefined }
    }
    Enums: {
      rule_match_type: "contains" | "exact" | "regex"
      transaction_source: "manual" | "ocr" | "email_webhook" | "migration" | "whatsapp" | "telegram"
      transaction_status:
        | "pendiente_revision"
        | "confirmada"
        | "duplicado"
        | "descartada"
      transaction_type:
        | "Ingreso"
        | "Gasto"
        | "Transferencia"
        | "Ahorro"
        | "Inversion"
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
    Enums: {
      rule_match_type: ["contains", "exact", "regex"],
      transaction_source: ["manual", "ocr", "email_webhook", "migration", "whatsapp", "telegram"],
      transaction_status: [
        "pendiente_revision",
        "confirmada",
        "duplicado",
        "descartada",
      ],
      transaction_type: [
        "Ingreso",
        "Gasto",
        "Transferencia",
        "Ahorro",
        "Inversion",
      ],
    },
  },
} as const
