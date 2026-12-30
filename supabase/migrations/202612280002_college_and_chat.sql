-- ============================================================================
-- CampusGenie — Migration 0002: College Info, Rules, Facilities, Chat & Audits
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.college_profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  college_name text NOT NULL,
  short_name text NOT NULL,
  established_year int,
  address text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  pincode text,
  website_url text NOT NULL,
  university_name text NOT NULL,
  principal_name text NOT NULL,
  principal_qualification text,
  contact_emails jsonb NOT NULL DEFAULT '[]'::jsonb,
  contact_phones jsonb NOT NULL DEFAULT '[]'::jsonb,
  working_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  office_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  category text NOT NULL DEFAULT 'college_profile',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL,
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.knowledge_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  source_type public.source_type_enum NOT NULL,
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  conflict_note text,
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_items_category_status
  ON public.knowledge_items (category, verification_status) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_knowledge_items_verified_by
  ON public.knowledge_items (verified_by);

-- Chat Conversations & Messages (Student-Isolated)
CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Campus Chat',
  last_message_at timestamptz NOT NULL DEFAULT now(),
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_recent
  ON public.conversations (user_id, last_message_at DESC);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]'::jsonb,
  tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  suggested_prompts jsonb NOT NULL DEFAULT '[]'::jsonb,
  model_name text,
  token_usage jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON public.messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_messages_user_id
  ON public.messages (user_id);

-- Administration & Audit Logs
CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'VERIFY', 'ARCHIVE', 'UPLOAD', 'ROLE_CHANGE')),
  entity_type text NOT NULL,
  entity_id uuid,
  summary text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_admin_created
  ON public.admin_activity_logs (admin_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  feature text NOT NULL CHECK (feature IN ('chat', 'rag_search', 'study_planner', 'function_calling', 'embedding')),
  model_name text NOT NULL,
  input_tokens int DEFAULT 0,
  output_tokens int DEFAULT 0,
  latency_ms int DEFAULT 0,
  status text NOT NULL DEFAULT 'success',
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_created
  ON public.ai_usage_logs (user_id, created_at DESC);

-- Triggers
DROP TRIGGER IF EXISTS trg_college_profile_updated_at ON public.college_profile;
CREATE TRIGGER trg_college_profile_updated_at
  BEFORE UPDATE ON public.college_profile
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_knowledge_items_updated_at ON public.knowledge_items;
CREATE TRIGGER trg_knowledge_items_updated_at
  BEFORE UPDATE ON public.knowledge_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_conversations_updated_at ON public.conversations;
CREATE TRIGGER trg_conversations_updated_at
  BEFORE UPDATE ON public.conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Enable RLS
ALTER TABLE public.college_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

-- Least-privilege Data API Grants
GRANT ALL ON public.college_profile, public.knowledge_items, public.conversations, public.messages, public.admin_activity_logs, public.ai_usage_logs TO service_role;
GRANT SELECT ON public.college_profile TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.college_profile TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_items TO authenticated;
REVOKE ALL ON public.knowledge_items FROM anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations, public.messages TO authenticated;
REVOKE ALL ON public.conversations, public.messages FROM anon;

GRANT SELECT, INSERT ON public.admin_activity_logs, public.ai_usage_logs TO authenticated;
REVOKE ALL ON public.admin_activity_logs, public.ai_usage_logs FROM anon;

-- Policies: college_profile
DROP POLICY IF EXISTS "College profile readable publicly" ON public.college_profile;
CREATE POLICY "College profile readable publicly"
  ON public.college_profile FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage college profile" ON public.college_profile;
CREATE POLICY "Admins manage college profile"
  ON public.college_profile FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- Policies: knowledge_items
DROP POLICY IF EXISTS "Authenticated users read active knowledge items" ON public.knowledge_items;
CREATE POLICY "Authenticated users read active knowledge items"
  ON public.knowledge_items FOR SELECT
  TO authenticated
  USING (
    (is_active = true AND verification_status NOT IN ('OUTDATED', 'ARCHIVED'))
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "Admins manage knowledge items" ON public.knowledge_items;
CREATE POLICY "Admins manage knowledge items"
  ON public.knowledge_items FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- Policies: conversations (Strictly owner-only; admins cannot snoop student chats)
DROP POLICY IF EXISTS "Users select own conversations" ON public.conversations;
CREATE POLICY "Users select own conversations"
  ON public.conversations FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Users insert own conversations" ON public.conversations;
CREATE POLICY "Users insert own conversations"
  ON public.conversations FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Users update own conversations" ON public.conversations;
CREATE POLICY "Users update own conversations"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()))
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users delete own conversations" ON public.conversations;
CREATE POLICY "Users delete own conversations"
  ON public.conversations FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Policies: messages (Strictly owner-only matching conversation ownership)
DROP POLICY IF EXISTS "Users select own messages" ON public.messages;
CREATE POLICY "Users select own messages"
  ON public.messages FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users insert own messages" ON public.messages;
CREATE POLICY "Users insert own messages"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id AND c.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users delete own messages" ON public.messages;
CREATE POLICY "Users delete own messages"
  ON public.messages FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Policies: admin_activity_logs & ai_usage_logs
DROP POLICY IF EXISTS "Admins read audit logs" ON public.admin_activity_logs;
CREATE POLICY "Admins read audit logs"
  ON public.admin_activity_logs FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins insert audit logs" ON public.admin_activity_logs;
CREATE POLICY "Admins insert audit logs"
  ON public.admin_activity_logs FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_admin()) AND admin_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins read AI usage logs" ON public.ai_usage_logs;
CREATE POLICY "Admins read AI usage logs"
  ON public.ai_usage_logs FOR SELECT
  TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Authenticated users insert own AI usage logs" ON public.ai_usage_logs;
CREATE POLICY "Authenticated users insert own AI usage logs"
  ON public.ai_usage_logs FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR (SELECT private.is_admin()));
