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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      categories: {
        Row: {
          created_at: string
          establishment_id: string
          id: string
          is_active: boolean
          name: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          establishment_id: string
          id?: string
          is_active?: boolean
          name: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          establishment_id?: string
          id?: string
          is_active?: boolean
          name?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "categories_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          human_until: string | null
          needs_human: boolean
          unread_count: number
          assigned_to: string | null
          last_message_preview: string | null
          created_at: string
          customer_id: string | null
          establishment_id: string
          id: string
          last_customer_message_at: string | null
          last_message_at: string
          mode: string
          order_draft: Json | null
          updated_at: string
          whatsapp_contact: string
        }
        ComputedFields: never
        Insert: {
          human_until?: string | null
          needs_human?: boolean
          unread_count?: number
          assigned_to?: string | null
          last_message_preview?: string | null
          created_at?: string
          customer_id?: string | null
          establishment_id: string
          id?: string
          last_customer_message_at?: string | null
          last_message_at?: string
          mode?: string
          order_draft?: Json | null
          updated_at?: string
          whatsapp_contact: string
        }
        Update: {
          human_until?: string | null
          needs_human?: boolean
          unread_count?: number
          assigned_to?: string | null
          last_message_preview?: string | null
          created_at?: string
          customer_id?: string | null
          establishment_id?: string
          id?: string
          last_customer_message_at?: string | null
          last_message_at?: string
          mode?: string
          order_draft?: Json | null
          updated_at?: string
          whatsapp_contact?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          created_at: string
          establishment_id: string
          id: string
          name: string
          phone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          establishment_id: string
          id?: string
          name: string
          phone: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          establishment_id?: string
          id?: string
          name?: string
          phone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      establishment_integrations: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          establishment_id: string
          external_account_id: string | null
          id: string
          provider: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          establishment_id: string
          external_account_id?: string | null
          id?: string
          provider: string
          status?: string
          updated_at?: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          establishment_id?: string
          external_account_id?: string | null
          id?: string
          provider?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "establishment_integrations_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      establishment_members: {
        Row: {
          created_at: string
          establishment_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          establishment_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          establishment_id?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "establishment_members_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "establishment_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      establishments: {
        Row: {
          pix_key: string | null
          pix_key_type: string | null
          pix_receiver_name: string | null
          pix_receiver_city: string | null
          accepted_payment_methods: string[]
          address: string | null
          cover_url: string | null
          created_at: string
          delivery_minutes: number
          description: string
          id: string
          is_active: boolean
          kind: string
          kitchen_capacity: number
          logo_url: string | null
          name: string
          opening_hours: NonNullable<Json>
          owner_id: string | null
          phone: string | null
          preparation_buffer_minutes: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          pix_key?: string | null
          pix_key_type?: string | null
          pix_receiver_name?: string | null
          pix_receiver_city?: string | null
          accepted_payment_methods?: string[]
          address?: string | null
          cover_url?: string | null
          created_at?: string
          delivery_minutes?: number
          description?: string
          id?: string
          is_active?: boolean
          kind: string
          kitchen_capacity?: number
          logo_url?: string | null
          name: string
          opening_hours?: NonNullable<Json>
          owner_id?: string | null
          phone?: string | null
          preparation_buffer_minutes?: number
          slug: string
          updated_at?: string
        }
        Update: {
          pix_key?: string | null
          pix_key_type?: string | null
          pix_receiver_name?: string | null
          pix_receiver_city?: string | null
          accepted_payment_methods?: string[]
          address?: string | null
          cover_url?: string | null
          created_at?: string
          delivery_minutes?: number
          description?: string
          id?: string
          is_active?: boolean
          kind?: string
          kitchen_capacity?: number
          logo_url?: string | null
          name?: string
          opening_hours?: NonNullable<Json>
          owner_id?: string | null
          phone?: string | null
          preparation_buffer_minutes?: number
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "establishments_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      item_options: {
        Row: {
          created_at: string
          establishment_id: string
          id: string
          is_active: boolean
          menu_item_id: string
          name: string
          price_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          establishment_id: string
          id?: string
          is_active?: boolean
          menu_item_id: string
          name: string
          price_cents?: number
        }
        Update: {
          created_at?: string
          establishment_id?: string
          id?: string
          is_active?: boolean
          menu_item_id?: string
          name?: string
          price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "item_options_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "item_options_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_items: {
        Row: {
          category_id: string
          created_at: string
          description: string
          establishment_id: string
          id: string
          image_url: string | null
          is_active: boolean
          is_featured: boolean
          name: string
          preparation_minutes: number
          price_cents: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          description?: string
          establishment_id: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          name: string
          preparation_minutes?: number
          price_cents: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: string
          establishment_id?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_featured?: boolean
          name?: string
          preparation_minutes?: number
          price_cents?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_items_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          sender_type: string
          sender_user_id: string | null
          body: string
          conversation_id: string
          created_at: string
          delivery_status: string
          direction: string
          error: Json | null
          establishment_id: string
          id: string
          message_type: string
          provider_message_id: string | null
          provider_timestamps: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          sender_type?: string
          sender_user_id?: string | null
          body?: string
          conversation_id: string
          created_at?: string
          delivery_status?: string
          direction: string
          error?: Json | null
          establishment_id: string
          id?: string
          message_type?: string
          provider_message_id?: string | null
          provider_timestamps?: NonNullable<Json>
        }
        Update: {
          sender_type?: string
          sender_user_id?: string | null
          body?: string
          conversation_id?: string
          created_at?: string
          delivery_status?: string
          direction?: string
          error?: Json | null
          establishment_id?: string
          id?: string
          message_type?: string
          provider_message_id?: string | null
          provider_timestamps?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          establishment_id: string
          id: string
          line_total_cents: number
          menu_item_id: string | null
          name_snapshot: string
          notes: string | null
          options: NonNullable<Json>
          order_id: string
          quantity: number
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          establishment_id: string
          id?: string
          line_total_cents: number
          menu_item_id?: string | null
          name_snapshot: string
          notes?: string | null
          options?: NonNullable<Json>
          order_id: string
          quantity: number
          unit_price_cents: number
        }
        Update: {
          created_at?: string
          establishment_id?: string
          id?: string
          line_total_cents?: number
          menu_item_id?: string | null
          name_snapshot?: string
          notes?: string | null
          options?: NonNullable<Json>
          order_id?: string
          quantity?: number
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_menu_item_id_fkey"
            columns: ["menu_item_id"]
            isOneToOne: false
            referencedRelation: "menu_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_status_history: {
        Row: {
          changed_by: string | null
          created_at: string
          establishment_id: string
          id: string
          note: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          created_at?: string
          establishment_id: string
          id?: string
          note?: string | null
          order_id: string
          status: Database["public"]["Enums"]["order_status"]
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          establishment_id?: string
          id?: string
          note?: string | null
          order_id?: string
          status?: Database["public"]["Enums"]["order_status"]
        }
        Relationships: [
          {
            foreignKeyName: "order_status_history_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          payment_status: string
          paid_at: string | null
          paid_by: string | null
          change_for_cents: number | null
          channel: Database["public"]["Enums"]["order_channel"]
          code: string
          completed_at: string | null
          confirmed_at: string | null
          conversation_id: string | null
          created_at: string
          customer_id: string | null
          delivery_address: string | null
          establishment_id: string
          estimated_wait_max: number
          estimated_wait_min: number
          fulfillment: Database["public"]["Enums"]["fulfillment_type"]
          id: string
          idempotency_key: string | null
          manual_wait_adjustment: number
          notes: string | null
          payment_method: string
          preparation_minutes: number
          status: Database["public"]["Enums"]["order_status"]
          total_cents: number
          tracking_token: string
          updated_at: string
          wait_reason: string | null
        }
        ComputedFields: never
        Insert: {
          payment_status?: string
          paid_at?: string | null
          paid_by?: string | null
          change_for_cents?: number | null
          channel?: Database["public"]["Enums"]["order_channel"]
          code?: string
          completed_at?: string | null
          confirmed_at?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          delivery_address?: string | null
          establishment_id: string
          estimated_wait_max: number
          estimated_wait_min: number
          fulfillment?: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          idempotency_key?: string | null
          manual_wait_adjustment?: number
          notes?: string | null
          payment_method?: string
          preparation_minutes?: number
          status?: Database["public"]["Enums"]["order_status"]
          total_cents: number
          tracking_token?: string
          updated_at?: string
          wait_reason?: string | null
        }
        Update: {
          payment_status?: string
          paid_at?: string | null
          paid_by?: string | null
          change_for_cents?: number | null
          channel?: Database["public"]["Enums"]["order_channel"]
          code?: string
          completed_at?: string | null
          confirmed_at?: string | null
          conversation_id?: string | null
          created_at?: string
          customer_id?: string | null
          delivery_address?: string | null
          establishment_id?: string
          estimated_wait_max?: number
          estimated_wait_min?: number
          fulfillment?: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          idempotency_key?: string | null
          manual_wait_adjustment?: number
          notes?: string | null
          payment_method?: string
          preparation_minutes?: number
          status?: Database["public"]["Enums"]["order_status"]
          total_cents?: number
          tracking_token?: string
          updated_at?: string
          wait_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          establishment_id: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          establishment_id: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          establishment_id?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_webhook_events: {
        Row: {
          attempts: number
          delivery_id: string
          establishment_id: string | null
          event: string
          id: string
          next_retry_at: string
          payload: NonNullable<Json>
          processed_at: string | null
          processing_error: string | null
          received_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          delivery_id: string
          establishment_id?: string | null
          event: string
          id?: string
          next_retry_at?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Update: {
          attempts?: number
          delivery_id?: string
          establishment_id?: string | null
          event?: string
          id?: string
          next_retry_at?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          processing_error?: string | null
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_webhook_events_establishment_id_fkey"
            columns: ["establishment_id"]
            isOneToOne: false
            referencedRelation: "establishments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      change_order_status: {
        Args: {
          _new_status: Database["public"]["Enums"]["order_status"]
          _note?: string
          _order_id: string
        }
        Returns: string
      }
      create_establishment: {
        Args: { _kind: string; _name: string }
        Returns: string
      }
      create_establishment_with_menu: {
        Args: {
          p_address: string
          p_category_name: string
          p_description: string
          p_item_name?: string | null
          p_item_preparation_minutes?: number
          p_item_price_cents?: number | null
          p_kind: string
          p_name: string
          p_phone: string
        }
        Returns: string
      }
      has_establishment_role: {
        Args: {
          _establishment_id: string
          _roles: Database["public"]["Enums"]["app_role"][]
        }
        Returns: boolean
      }
      user_establishment_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
    }
    Enums: {
      app_role: "owner" | "attendant" | "kitchen"
      fulfillment_type: "pickup" | "delivery"
      order_channel: "digital" | "whatsapp"
      order_status:
        | "received"
        | "confirmed"
        | "preparing"
        | "ready"
        | "out_for_delivery"
        | "completed"
        | "cancelled"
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
      app_role: ["owner", "attendant", "kitchen"],
      fulfillment_type: ["pickup", "delivery"],
      order_channel: ["digital", "whatsapp"],
      order_status: [
        "received",
        "confirmed",
        "preparing",
        "ready",
        "out_for_delivery",
        "completed",
        "cancelled",
      ],
    },
  },
} as const
