-- Caixa de entrada de atendimento: conversas e mensagens com autoria,
-- pausa da IA, fila de "precisa de humano" e contador de não lidas.
-- Migration aditiva: so adiciona colunas e indices, nao altera politicas.

ALTER TABLE public.conversations
  ADD COLUMN human_until timestamptz,
  ADD COLUMN needs_human boolean NOT NULL DEFAULT false,
  ADD COLUMN unread_count integer NOT NULL DEFAULT 0,
  ADD COLUMN assigned_to uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN last_message_preview text;

ALTER TABLE public.conversations
  ADD CONSTRAINT conversations_unread_count_check CHECK (unread_count >= 0);

ALTER TABLE public.messages
  ADD COLUMN sender_type text,
  ADD COLUMN sender_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.messages
  ADD CONSTRAINT messages_sender_type_check
  CHECK (sender_type IS NULL OR sender_type IN ('customer', 'assistant', 'human_panel', 'human_phone', 'system'));

CREATE INDEX IF NOT EXISTS conversations_inbox_idx
  ON public.conversations (establishment_id, needs_human DESC, last_message_at DESC);
CREATE INDEX IF NOT EXISTS conversations_assigned_to_idx
  ON public.conversations (assigned_to) WHERE assigned_to IS NOT NULL;
CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
  ON public.messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS messages_sender_user_idx
  ON public.messages (sender_user_id) WHERE sender_user_id IS NOT NULL;
