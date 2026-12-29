/**
 * Database types, in the shape `supabase gen types typescript` produces.
 * Regenerate after changing a migration: npm run db:types
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      agent_run_steps: {
        Row: {
          cache_creation_tokens: number | null;
          cache_read_tokens: number | null;
          created_at: string | null;
          id: string;
          input_tokens: number | null;
          latency_ms: number | null;
          message: Json | null;
          output_tokens: number | null;
          role: string;
          run_id: string;
          step_number: number;
          tool_input: Json | null;
          tool_name: string | null;
          tool_output: Json | null;
        };
        Insert: {
          cache_creation_tokens?: number | null;
          cache_read_tokens?: number | null;
          created_at?: string | null;
          id?: string;
          input_tokens?: number | null;
          latency_ms?: number | null;
          message?: Json | null;
          output_tokens?: number | null;
          role: string;
          run_id: string;
          step_number: number;
          tool_input?: Json | null;
          tool_name?: string | null;
          tool_output?: Json | null;
        };
        Update: {
          cache_creation_tokens?: number | null;
          cache_read_tokens?: number | null;
          created_at?: string | null;
          id?: string;
          input_tokens?: number | null;
          latency_ms?: number | null;
          message?: Json | null;
          output_tokens?: number | null;
          role?: string;
          run_id?: string;
          step_number?: number;
          tool_input?: Json | null;
          tool_name?: string | null;
          tool_output?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "agent_run_steps_run_id_fkey";
            columns: ["run_id"];
            isOneToOne: false;
            referencedRelation: "agent_runs";
            referencedColumns: ["id"];
          },
        ];
      };
      agent_runs: {
        Row: {
          business_id: string;
          cost_usd: number;
          created_at: string | null;
          ended_at: string | null;
          error: Json | null;
          goal: string | null;
          id: string;
          input: Json | null;
          locked_until: string | null;
          max_steps: number;
          started_at: string | null;
          status: string;
          step_count: number;
          stop_reason: string | null;
          total_cache_read_tokens: number;
          total_cache_write_tokens: number;
          total_input_tokens: number;
          total_output_tokens: number;
          triggered_by: string;
          triggered_user_id: string | null;
          updated_at: string | null;
        };
        Insert: {
          business_id: string;
          cost_usd?: number;
          created_at?: string | null;
          ended_at?: string | null;
          error?: Json | null;
          goal?: string | null;
          id?: string;
          input?: Json | null;
          locked_until?: string | null;
          max_steps?: number;
          started_at?: string | null;
          status?: string;
          step_count?: number;
          stop_reason?: string | null;
          total_cache_read_tokens?: number;
          total_cache_write_tokens?: number;
          total_input_tokens?: number;
          total_output_tokens?: number;
          triggered_by: string;
          triggered_user_id?: string | null;
          updated_at?: string | null;
        };
        Update: {
          business_id?: string;
          cost_usd?: number;
          created_at?: string | null;
          ended_at?: string | null;
          error?: Json | null;
          goal?: string | null;
          id?: string;
          input?: Json | null;
          locked_until?: string | null;
          max_steps?: number;
          started_at?: string | null;
          status?: string;
          step_count?: number;
          stop_reason?: string | null;
          total_cache_read_tokens?: number;
          total_cache_write_tokens?: number;
          total_input_tokens?: number;
          total_output_tokens?: number;
          triggered_by?: string;
          triggered_user_id?: string | null;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "agent_runs_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      business_sending_credentials: {
        Row: {
          business_id: string;
          created_at: string;
          imap_password: string | null;
          smtp_password: string | null;
          updated_at: string;
          usesend_api_key: string | null;
          usesend_webhook_secret: string | null;
        };
        Insert: {
          business_id: string;
          created_at?: string;
          imap_password?: string | null;
          smtp_password?: string | null;
          updated_at?: string;
          usesend_api_key?: string | null;
          usesend_webhook_secret?: string | null;
        };
        Update: {
          business_id?: string;
          created_at?: string;
          imap_password?: string | null;
          smtp_password?: string | null;
          updated_at?: string;
          usesend_api_key?: string | null;
          usesend_webhook_secret?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "business_sending_credentials_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      businesses: {
        Row: {
          allowed_link_domains: string[];
          autopilot_daily_email_limit: number;
          autopilot_enabled: boolean;
          autopilot_last_run_at: string | null;
          autopilot_min_fit_score: number;
          brand_voice: Json | null;
          created_at: string | null;
          daily_agent_budget_usd: number | null;
          description: string | null;
          email_provider: string;
          id: string;
          imap_enabled: boolean;
          imap_host: string | null;
          imap_last_checked_at: string | null;
          imap_last_error: string | null;
          imap_last_uid: number | null;
          imap_mailbox: string | null;
          imap_port: number | null;
          imap_security: string | null;
          imap_uidvalidity: number | null;
          imap_username: string | null;
          industry: string | null;
          mailing_address: string | null;
          name: string;
          owner_id: string;
          pricing_model: string | null;
          primary_offer: string | null;
          sender_email: string | null;
          sender_name: string | null;
          sending_paused: boolean;
          smtp_host: string | null;
          smtp_port: number | null;
          smtp_security: string | null;
          smtp_username: string | null;
          target_region: string | null;
          timezone: string | null;
          updated_at: string | null;
          usesend_base_url: string | null;
          value_propositions: string[] | null;
          website_url: string | null;
        };
        Insert: {
          allowed_link_domains?: string[];
          autopilot_daily_email_limit?: number;
          autopilot_enabled?: boolean;
          autopilot_last_run_at?: string | null;
          autopilot_min_fit_score?: number;
          brand_voice?: Json | null;
          created_at?: string | null;
          daily_agent_budget_usd?: number | null;
          description?: string | null;
          email_provider?: string;
          id?: string;
          imap_enabled?: boolean;
          imap_host?: string | null;
          imap_last_checked_at?: string | null;
          imap_last_error?: string | null;
          imap_last_uid?: number | null;
          imap_mailbox?: string | null;
          imap_port?: number | null;
          imap_security?: string | null;
          imap_uidvalidity?: number | null;
          imap_username?: string | null;
          industry?: string | null;
          mailing_address?: string | null;
          name: string;
          owner_id: string;
          pricing_model?: string | null;
          primary_offer?: string | null;
          sender_email?: string | null;
          sender_name?: string | null;
          sending_paused?: boolean;
          smtp_host?: string | null;
          smtp_port?: number | null;
          smtp_security?: string | null;
          smtp_username?: string | null;
          target_region?: string | null;
          timezone?: string | null;
          updated_at?: string | null;
          usesend_base_url?: string | null;
          value_propositions?: string[] | null;
          website_url?: string | null;
        };
        Update: {
          allowed_link_domains?: string[];
          autopilot_daily_email_limit?: number;
          autopilot_enabled?: boolean;
          autopilot_last_run_at?: string | null;
          autopilot_min_fit_score?: number;
          brand_voice?: Json | null;
          created_at?: string | null;
          daily_agent_budget_usd?: number | null;
          description?: string | null;
          email_provider?: string;
          id?: string;
          imap_enabled?: boolean;
          imap_host?: string | null;
          imap_last_checked_at?: string | null;
          imap_last_error?: string | null;
          imap_last_uid?: number | null;
          imap_mailbox?: string | null;
          imap_port?: number | null;
          imap_security?: string | null;
          imap_uidvalidity?: number | null;
          imap_username?: string | null;
          industry?: string | null;
          mailing_address?: string | null;
          name?: string;
          owner_id?: string;
          pricing_model?: string | null;
          primary_offer?: string | null;
          sender_email?: string | null;
          sender_name?: string | null;
          sending_paused?: boolean;
          smtp_host?: string | null;
          smtp_port?: number | null;
          smtp_security?: string | null;
          smtp_username?: string | null;
          target_region?: string | null;
          timezone?: string | null;
          updated_at?: string | null;
          usesend_base_url?: string | null;
          value_propositions?: string[] | null;
          website_url?: string | null;
        };
        Relationships: [];
      };
      email_drafts: {
        Row: {
          approval_required: boolean;
          approved_at: string | null;
          approved_by: string | null;
          auto_approved: boolean;
          body_html: string;
          body_markdown: string;
          business_id: string;
          created_at: string | null;
          from_email: string | null;
          from_name: string | null;
          generated_in_run: string | null;
          hold_reason: string | null;
          id: string;
          lead_id: string;
          scheduled_at: string | null;
          sequence_id: string | null;
          status: string;
          step_number: number;
          subject: string;
          updated_at: string | null;
        };
        Insert: {
          approval_required?: boolean;
          approved_at?: string | null;
          approved_by?: string | null;
          auto_approved?: boolean;
          body_html: string;
          body_markdown: string;
          business_id: string;
          created_at?: string | null;
          from_email?: string | null;
          from_name?: string | null;
          generated_in_run?: string | null;
          hold_reason?: string | null;
          id?: string;
          lead_id: string;
          scheduled_at?: string | null;
          sequence_id?: string | null;
          status?: string;
          step_number?: number;
          subject: string;
          updated_at?: string | null;
        };
        Update: {
          approval_required?: boolean;
          approved_at?: string | null;
          approved_by?: string | null;
          auto_approved?: boolean;
          body_html?: string;
          body_markdown?: string;
          business_id?: string;
          created_at?: string | null;
          from_email?: string | null;
          from_name?: string | null;
          generated_in_run?: string | null;
          hold_reason?: string | null;
          id?: string;
          lead_id?: string;
          scheduled_at?: string | null;
          sequence_id?: string | null;
          status?: string;
          step_number?: number;
          subject?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_drafts_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_drafts_generated_in_run_fkey";
            columns: ["generated_in_run"];
            isOneToOne: false;
            referencedRelation: "agent_runs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_drafts_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_drafts_sequence_id_fkey";
            columns: ["sequence_id"];
            isOneToOne: false;
            referencedRelation: "email_sequences";
            referencedColumns: ["id"];
          },
        ];
      };
      email_sends: {
        Row: {
          bounced_at: string | null;
          business_id: string;
          clicked_at: string | null;
          complained_at: string | null;
          created_at: string | null;
          delivered_at: string | null;
          draft_id: string;
          error: Json | null;
          id: string;
          lead_id: string;
          opened_at: string | null;
          provider: string;
          provider_message_id: string | null;
          rfc_message_id: string | null;
          sent_at: string | null;
          status: string;
          to_email: string | null;
        };
        Insert: {
          bounced_at?: string | null;
          business_id: string;
          clicked_at?: string | null;
          complained_at?: string | null;
          created_at?: string | null;
          delivered_at?: string | null;
          draft_id: string;
          error?: Json | null;
          id?: string;
          lead_id: string;
          opened_at?: string | null;
          provider?: string;
          provider_message_id?: string | null;
          rfc_message_id?: string | null;
          sent_at?: string | null;
          status?: string;
          to_email?: string | null;
        };
        Update: {
          bounced_at?: string | null;
          business_id?: string;
          clicked_at?: string | null;
          complained_at?: string | null;
          created_at?: string | null;
          delivered_at?: string | null;
          draft_id?: string;
          error?: Json | null;
          id?: string;
          lead_id?: string;
          opened_at?: string | null;
          provider?: string;
          provider_message_id?: string | null;
          rfc_message_id?: string | null;
          sent_at?: string | null;
          status?: string;
          to_email?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_sends_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_sends_draft_id_fkey";
            columns: ["draft_id"];
            isOneToOne: false;
            referencedRelation: "email_drafts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "email_sends_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      email_sequences: {
        Row: {
          business_id: string;
          created_at: string | null;
          description: string | null;
          id: string;
          is_active: boolean;
          name: string;
          steps: Json;
          updated_at: string | null;
        };
        Insert: {
          business_id: string;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          steps?: Json;
          updated_at?: string | null;
        };
        Update: {
          business_id?: string;
          created_at?: string | null;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          steps?: Json;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "email_sequences_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      icp_profiles: {
        Row: {
          business_id: string;
          created_at: string | null;
          disqualifiers: Json | null;
          firmographics: Json | null;
          generated_by: string | null;
          id: string;
          is_active: boolean;
          persona_name: string | null;
          psychographics: Json | null;
          raw_prompt: string | null;
          search_keywords: string[] | null;
          target_titles: string[] | null;
          version: number;
        };
        Insert: {
          business_id: string;
          created_at?: string | null;
          disqualifiers?: Json | null;
          firmographics?: Json | null;
          generated_by?: string | null;
          id?: string;
          is_active?: boolean;
          persona_name?: string | null;
          psychographics?: Json | null;
          raw_prompt?: string | null;
          search_keywords?: string[] | null;
          target_titles?: string[] | null;
          version?: number;
        };
        Update: {
          business_id?: string;
          created_at?: string | null;
          disqualifiers?: Json | null;
          firmographics?: Json | null;
          generated_by?: string | null;
          id?: string;
          is_active?: boolean;
          persona_name?: string | null;
          psychographics?: Json | null;
          raw_prompt?: string | null;
          search_keywords?: string[] | null;
          target_titles?: string[] | null;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "icp_profiles_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
      lead_replies: {
        Row: {
          auto_submitted: boolean;
          body_text: string | null;
          business_id: string;
          category: string;
          category_source: string;
          created_at: string;
          dedupe_key: string;
          from_email: string;
          id: string;
          in_reply_to: string | null;
          lead_id: string;
          message_id: string | null;
          needs_review: boolean;
          opt_out: boolean;
          provider: string;
          received_at: string;
          snippet: string | null;
          subject: string | null;
          to_email: string | null;
        };
        Insert: {
          auto_submitted?: boolean;
          body_text?: string | null;
          business_id: string;
          category: string;
          category_source?: string;
          created_at?: string;
          dedupe_key: string;
          from_email: string;
          id?: string;
          in_reply_to?: string | null;
          lead_id: string;
          message_id?: string | null;
          needs_review?: boolean;
          opt_out?: boolean;
          provider?: string;
          received_at?: string;
          snippet?: string | null;
          subject?: string | null;
          to_email?: string | null;
        };
        Update: {
          auto_submitted?: boolean;
          body_text?: string | null;
          business_id?: string;
          category?: string;
          category_source?: string;
          created_at?: string;
          dedupe_key?: string;
          from_email?: string;
          id?: string;
          in_reply_to?: string | null;
          lead_id?: string;
          message_id?: string | null;
          needs_review?: boolean;
          opt_out?: boolean;
          provider?: string;
          received_at?: string;
          snippet?: string | null;
          subject?: string | null;
          to_email?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "lead_replies_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lead_replies_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
        ];
      };
      leads: {
        Row: {
          business_id: string;
          company_domain: string | null;
          company_name: string | null;
          contact_email: string | null;
          contact_linkedin: string | null;
          contact_name: string | null;
          contact_title: string | null;
          created_at: string | null;
          discovered_in_run: string | null;
          disqualifier_reason: string | null;
          evidence: Json | null;
          fit_reasoning: string | null;
          fit_score: number | null;
          icp_profile_id: string | null;
          id: string;
          last_reply_at: string | null;
          replied_at: string | null;
          reply_category: string | null;
          reply_needs_review: boolean;
          source: string | null;
          source_url: string | null;
          status: string;
          updated_at: string | null;
        };
        Insert: {
          business_id: string;
          company_domain?: string | null;
          company_name?: string | null;
          contact_email?: string | null;
          contact_linkedin?: string | null;
          contact_name?: string | null;
          contact_title?: string | null;
          created_at?: string | null;
          discovered_in_run?: string | null;
          disqualifier_reason?: string | null;
          evidence?: Json | null;
          fit_reasoning?: string | null;
          fit_score?: number | null;
          icp_profile_id?: string | null;
          id?: string;
          last_reply_at?: string | null;
          replied_at?: string | null;
          reply_category?: string | null;
          reply_needs_review?: boolean;
          source?: string | null;
          source_url?: string | null;
          status?: string;
          updated_at?: string | null;
        };
        Update: {
          business_id?: string;
          company_domain?: string | null;
          company_name?: string | null;
          contact_email?: string | null;
          contact_linkedin?: string | null;
          contact_name?: string | null;
          contact_title?: string | null;
          created_at?: string | null;
          discovered_in_run?: string | null;
          disqualifier_reason?: string | null;
          evidence?: Json | null;
          fit_reasoning?: string | null;
          fit_score?: number | null;
          icp_profile_id?: string | null;
          id?: string;
          last_reply_at?: string | null;
          replied_at?: string | null;
          reply_category?: string | null;
          reply_needs_review?: boolean;
          source?: string | null;
          source_url?: string | null;
          status?: string;
          updated_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "leads_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_discovered_in_run_fkey";
            columns: ["discovered_in_run"];
            isOneToOne: false;
            referencedRelation: "agent_runs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "leads_icp_profile_id_fkey";
            columns: ["icp_profile_id"];
            isOneToOne: false;
            referencedRelation: "icp_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      marketing_plans: {
        Row: {
          budget_estimate: number | null;
          business_id: string;
          channels: Json | null;
          content_pillars: string[] | null;
          created_at: string | null;
          icp_profile_id: string | null;
          id: string;
          markdown: string | null;
          objectives: Json | null;
          status: string;
          title: string | null;
          updated_at: string | null;
          version: number;
          weekly_calendar: Json | null;
        };
        Insert: {
          budget_estimate?: number | null;
          business_id: string;
          channels?: Json | null;
          content_pillars?: string[] | null;
          created_at?: string | null;
          icp_profile_id?: string | null;
          id?: string;
          markdown?: string | null;
          objectives?: Json | null;
          status?: string;
          title?: string | null;
          updated_at?: string | null;
          version?: number;
          weekly_calendar?: Json | null;
        };
        Update: {
          budget_estimate?: number | null;
          business_id?: string;
          channels?: Json | null;
          content_pillars?: string[] | null;
          created_at?: string | null;
          icp_profile_id?: string | null;
          id?: string;
          markdown?: string | null;
          objectives?: Json | null;
          status?: string;
          title?: string | null;
          updated_at?: string | null;
          version?: number;
          weekly_calendar?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: "marketing_plans_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "marketing_plans_icp_profile_id_fkey";
            columns: ["icp_profile_id"];
            isOneToOne: false;
            referencedRelation: "icp_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      unsubscribes: {
        Row: {
          business_id: string;
          email: string;
          id: string;
          reason: string | null;
          token: string | null;
          unsubscribed_at: string | null;
        };
        Insert: {
          business_id: string;
          email: string;
          id?: string;
          reason?: string | null;
          token?: string | null;
          unsubscribed_at?: string | null;
        };
        Update: {
          business_id?: string;
          email?: string;
          id?: string;
          reason?: string | null;
          token?: string | null;
          unsubscribed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "unsubscribes_business_id_fkey";
            columns: ["business_id"];
            isOneToOne: false;
            referencedRelation: "businesses";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: Record<never, never>;
    Functions: {
      record_lead_reply: {
        Args: {
          p_business_id: string;
          p_lead_id: string;
          p_provider: string;
          p_message_id: string;
          p_dedupe_key: string;
          p_in_reply_to: string;
          p_from_email: string;
          p_to_email: string;
          p_subject: string;
          p_body_text: string;
          p_snippet: string;
          p_category: string;
          p_category_source: string;
          p_needs_review: boolean;
          p_auto_submitted: boolean;
          p_opt_out: boolean;
          p_received_at: string;
        };
        Returns: Json;
      };
      record_unsubscribe: {
        Args: {
          p_business_id: string;
          p_email: string;
          p_token: string;
          p_reason?: string;
        };
        Returns: undefined;
      };
      unsubscribe_token: {
        Args: {
          b_id: string;
          em: string;
        };
        Returns: string;
      };
      user_owns_business: {
        Args: {
          b_id: string;
        };
        Returns: boolean;
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

type PublicTables = Database["public"]["Tables"];
export type Tables<T extends keyof PublicTables> = PublicTables[T]["Row"];
export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]["Insert"];
export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]["Update"];
