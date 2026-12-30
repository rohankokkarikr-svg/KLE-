-- ============================================================================
-- CampusGenie — Combined Checkpoint 2 SQL Setup (Dashboard SQL Editor Helper)
-- Combines migrations 0001, 0002, and 0003 into one idempotent script.
-- Run this in Supabase Dashboard -> SQL Editor for project txgbxusdzvkupqdcjvek.
-- ============================================================================

-- === MIGRATION 0001: Extensions, Enums, Core Auth, Profiles & RLS ===
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector SCHEMA extensions;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'app_role') THEN
    CREATE TYPE public.app_role AS ENUM ('student', 'admin', 'faculty');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'verification_status_enum') THEN
    CREATE TYPE public.verification_status_enum AS ENUM (
      'VERIFIED_OFFICIAL',
      'USER_REPORTED',
      'PENDING_VERIFICATION',
      'CONFLICTING',
      'OUTDATED',
      'ARCHIVED'
    );
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'source_type_enum') THEN
    CREATE TYPE public.source_type_enum AS ENUM (
      'OFFICIAL_DOCUMENT',
      'OFFICIAL_WEBSITE',
      'UNIVERSITY_SYLLABUS',
      'ADMIN_ENTRY',
      'USER_REPORTED',
      'EXTERNAL_REFERENCE'
    );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.academic_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text UNIQUE NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  syllabus_framework text NOT NULL DEFAULT 'SEP',
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  duration_years int NOT NULL DEFAULT 3 CHECK (duration_years BETWEEN 1 AND 6),
  total_semesters int NOT NULL DEFAULT 6 CHECK (total_semesters BETWEEN 1 AND 12),
  divisions_count int NOT NULL DEFAULT 3 CHECK (divisions_count >= 1),
  eligibility text NOT NULL,
  fee_amount numeric(10, 2),
  fee_period text NOT NULL DEFAULT 'unknown' CHECK (fee_period IN ('unknown', 'annual', 'total_course', 'per_semester')),
  framework text NOT NULL DEFAULT 'SEP',
  category text NOT NULL DEFAULT 'courses',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text UNIQUE NOT NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  role public.app_role NOT NULL DEFAULT 'student',
  usn text UNIQUE,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  semester_number int CHECK (semester_number BETWEEN 1 AND 6),
  division text CHECK (division IN ('A', 'B', 'C')),
  phone text,
  preferred_study_time text NOT NULL DEFAULT 'evening' CHECK (preferred_study_time IN ('morning', 'afternoon', 'evening', 'night')),
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role_active ON public.profiles (role, is_active);
CREATE INDEX IF NOT EXISTS idx_profiles_course_id ON public.profiles (course_id);
CREATE INDEX IF NOT EXISTS idx_profiles_semester_division ON public.profiles (semester_number, division);

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role = 'admin'
      AND p.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION private.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active = true
  );
$$;

REVOKE ALL ON FUNCTION private.is_active_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_active_user() TO authenticated;

CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('postgres', 'supabase_admin', 'service_role') OR private.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Forbidden: role changes require administrator authorization' USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    RAISE EXCEPTION 'Forbidden: account activation changes require administrator authorization' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_protect_profile_privileged_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_privileged_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  default_bca_id uuid;
  raw_name text;
  raw_sem int;
  raw_div text;
  raw_usn text;
BEGIN
  SELECT id INTO default_bca_id FROM public.courses WHERE code = 'BCA' LIMIT 1;

  raw_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1), 'CampusGenie Student');
  raw_sem := CASE
    WHEN (NEW.raw_user_meta_data ->> 'semester_number') ~ '^[1-6]$'
    THEN (NEW.raw_user_meta_data ->> 'semester_number')::int
    ELSE 1
  END;
  raw_div := CASE
    WHEN upper(COALESCE(NEW.raw_user_meta_data ->> 'division', '')) IN ('A', 'B', 'C')
    THEN upper(NEW.raw_user_meta_data ->> 'division')
    ELSE 'A'
  END;
  raw_usn := NULLIF(upper(trim(COALESCE(NEW.raw_user_meta_data ->> 'usn', ''))), '');

  INSERT INTO public.profiles (
    id, email, full_name, role, usn, course_id, semester_number, division
  )
  VALUES (
    NEW.id, NEW.email, raw_name, 'student', raw_usn, default_bca_id, raw_sem, raw_div
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_active_user() TO authenticated, service_role;
GRANT ALL ON public.academic_years, public.courses, public.profiles TO service_role;
GRANT SELECT ON public.academic_years, public.courses TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.academic_years, public.courses TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
REVOKE ALL ON public.profiles FROM anon;

DROP POLICY IF EXISTS "Academic years readable by anyone" ON public.academic_years;
CREATE POLICY "Academic years readable by anyone"
  ON public.academic_years FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage academic years" ON public.academic_years;
CREATE POLICY "Admins manage academic years"
  ON public.academic_years FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Active courses readable publicly" ON public.courses;
CREATE POLICY "Active courses readable publicly"
  ON public.courses FOR SELECT TO anon, authenticated
  USING (is_active = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins manage courses" ON public.courses;
CREATE POLICY "Admins manage courses"
  ON public.courses FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Users read own profile or admin reads all" ON public.profiles;
CREATE POLICY "Users read own profile or admin reads all"
  ON public.profiles FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = id OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Users update own profile or admin updates all" ON public.profiles;
CREATE POLICY "Users update own profile or admin updates all"
  ON public.profiles FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = id OR (SELECT private.is_admin()))
  WITH CHECK ((SELECT auth.uid()) = id OR (SELECT private.is_admin()));

-- === MIGRATION 0002: College Info, Knowledge Base, Chat & Audits ===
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

ALTER TABLE public.college_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.college_profile, public.knowledge_items, public.conversations, public.messages, public.admin_activity_logs, public.ai_usage_logs TO service_role;
GRANT SELECT ON public.college_profile TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.college_profile TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.knowledge_items TO authenticated;
REVOKE ALL ON public.knowledge_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.conversations, public.messages TO authenticated;
REVOKE ALL ON public.conversations, public.messages FROM anon;
GRANT SELECT, INSERT ON public.admin_activity_logs, public.ai_usage_logs TO authenticated;
REVOKE ALL ON public.admin_activity_logs, public.ai_usage_logs FROM anon;

DROP POLICY IF EXISTS "College profile readable publicly" ON public.college_profile;
CREATE POLICY "College profile readable publicly"
  ON public.college_profile FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Admins manage college profile" ON public.college_profile;
CREATE POLICY "Admins manage college profile"
  ON public.college_profile FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Authenticated users read active knowledge items" ON public.knowledge_items;
CREATE POLICY "Authenticated users read active knowledge items"
  ON public.knowledge_items FOR SELECT TO authenticated
  USING ((is_active = true AND verification_status NOT IN ('OUTDATED', 'ARCHIVED')) OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins manage knowledge items" ON public.knowledge_items;
CREATE POLICY "Admins manage knowledge items"
  ON public.knowledge_items FOR ALL TO authenticated
  USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Users select own conversations" ON public.conversations;
CREATE POLICY "Users select own conversations"
  ON public.conversations FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Users insert own conversations" ON public.conversations;
CREATE POLICY "Users insert own conversations"
  ON public.conversations FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Users update own conversations" ON public.conversations;
CREATE POLICY "Users update own conversations"
  ON public.conversations FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()))
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users delete own conversations" ON public.conversations;
CREATE POLICY "Users delete own conversations"
  ON public.conversations FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users select own messages" ON public.messages;
CREATE POLICY "Users select own messages"
  ON public.messages FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Users insert own messages" ON public.messages;
CREATE POLICY "Users insert own messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.conversations c WHERE c.id = conversation_id AND c.user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Users delete own messages" ON public.messages;
CREATE POLICY "Users delete own messages"
  ON public.messages FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Admins read audit logs" ON public.admin_activity_logs;
CREATE POLICY "Admins read audit logs"
  ON public.admin_activity_logs FOR SELECT TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins insert audit logs" ON public.admin_activity_logs;
CREATE POLICY "Admins insert audit logs"
  ON public.admin_activity_logs FOR INSERT TO authenticated
  WITH CHECK ((SELECT private.is_admin()) AND admin_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Admins read AI usage logs" ON public.ai_usage_logs;
CREATE POLICY "Admins read AI usage logs"
  ON public.ai_usage_logs FOR SELECT TO authenticated
  USING ((SELECT private.is_admin()));

DROP POLICY IF EXISTS "Authenticated users insert own AI usage logs" ON public.ai_usage_logs;
CREATE POLICY "Authenticated users insert own AI usage logs"
  ON public.ai_usage_logs FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id OR (SELECT private.is_admin()));

-- === MIGRATION 0003: Seed Initial KLE BCA Gokak Knowledge ===
INSERT INTO public.academic_years (label, start_date, end_date, syllabus_framework, is_current)
VALUES ('2026-27', '2026-06-01', '2027-05-31', 'SEP', true)
ON CONFLICT (label) DO NOTHING;

INSERT INTO public.courses (
  code, name, duration_years, total_semesters, divisions_count, eligibility,
  fee_amount, fee_period, framework, category, title, content,
  source_type, source_reference, verification_status
)
VALUES (
  'BCA',
  'Bachelor of Computer Applications',
  3, 6, 3,
  'PUC / 10+2 or equivalent from a recognized board',
  25000.00, 'unknown', 'SEP', 'courses',
  'Bachelor of Computer Applications (BCA) — SEP Curriculum',
  'Three-year (6 semesters) undergraduate computer applications degree affiliated with Rani Channamma University, Belagavi (RCUB) under State Education Policy (SEP). 3 BCA divisions are active. Reported fee is ₹25,000, though whether this figure is annual or total course fee is pending official verification.',
  'OFFICIAL_WEBSITE',
  'https://klebcagokak.com/ & https://rcub.ac.in/uploads/pdf/Syllabus/UG_SEP_Syllabus_1_to_6/BCA.pdf',
  'VERIFIED_OFFICIAL'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.college_profile (
  college_name, short_name, established_year, address, city, state, pincode,
  website_url, university_name, principal_name, principal_qualification,
  contact_emails, contact_phones, working_hours, office_hours,
  title, content, source_type, source_reference, verification_status
)
SELECT
  'KLE Society''s College of Bachelor of Computer Applications (BCA), Gokak',
  'KLE BCA Gokak',
  2018,
  'Near Byalikata Circle, Gokak - 591307, Dist: Belagavi, Karnataka, India',
  'Gokak', 'Karnataka', '591307',
  'https://klebcagokak.com/',
  'Rani Channamma University, Belagavi (RCUB)',
  'Prof. Prashant M. Kivati',
  'B.E., M.Tech in Computer Science & Engineering',
  '["klebcagokak@gmail.com", "info@klebcagokak.com"]'::jsonb,
  '["08332-228650", "+91 9980536788", "+91 7204349740"]'::jsonb,
  '{"days": "Monday - Saturday", "regular_timings": "9:30 AM - 1:30 PM", "daily_break": "11:30 AM - 11:45 AM", "weekly_holiday": "Sunday"}'::jsonb,
  '{"days": "Monday - Saturday", "timings": "9:30 AM - 5:30 PM"}'::jsonb,
  'Official College Profile — KLE Society''s College of BCA, Gokak',
  'Established in 2018 near Byalikata, Gokak, Karnataka. Affiliated with Rani Channamma University, Belagavi. Led by Principal Prof. Prashant M. Kivati (verified from klebcagokak.com; initial user-supplied notes spelled the surname as Kimati). Regular classes run 9:30 AM to 1:30 PM (Monday–Saturday) with an 11:30 AM–11:45 AM break; college office operates 9:30 AM to 5:30 PM.',
  'OFFICIAL_WEBSITE', 'https://klebcagokak.com/', 'VERIFIED_OFFICIAL'
WHERE NOT EXISTS (SELECT 1 FROM public.college_profile);

INSERT INTO public.knowledge_items (
  category, title, content, tags, source_type, source_reference,
  verification_status, conflict_note
)
SELECT * FROM (VALUES
  (
    'attendance',
    'Minimum 75% Attendance Requirement',
    'Students must maintain at least 75% attendance separately in every subject to be eligible for Internal Assessment (IA) examinations and semester-end examinations. Valid medical certificates are required for health-related attendance shortages.',
    ARRAY['attendance', 'ia', 'exam', '75%'],
    'OFFICIAL_DOCUMENT'::public.source_type_enum,
    'Students'' Code of Conduct — KLE BBA & BCA Institutions (RCU Belagavi Cluster)',
    'VERIFIED_OFFICIAL'::public.verification_status_enum,
    NULL
  ),
  (
    'attendance',
    'Attendance Condonation Process & Fee (User Reported)',
    'Reportedly, students may submit a written condonation application to the Principal before semester examinations for medical (with valid certificate) or other genuine reasons (with written explanation). Approval is strictly discretionary—not automatic or guaranteed—and may consider cases below 60% with a reported fee of ₹500 per student per semester.',
    ARRAY['condonation', 'attendance', 'fee', 'principal'],
    'USER_REPORTED'::public.source_type_enum,
    'Student/User supplied condonation notes (awaiting official circular upload)',
    'USER_REPORTED'::public.verification_status_enum,
    NULL
  ),
  (
    'dress_code',
    'College Dress Code — Students'' Code of Conduct',
    'Uniform (blazer and shoes) on Monday and Tuesday; formal dress on Wednesday and Thursday; casual dress on Friday and Saturday. Students must wear an institutional photo ID card during classes and practicals.',
    ARRAY['dress code', 'uniform', 'id card', 'blazer'],
    'OFFICIAL_DOCUMENT'::public.source_type_enum,
    'Students'' Code of Conduct — KLE BBA & BCA Institutions',
    'VERIFIED_OFFICIAL'::public.verification_status_enum,
    'Compare with separate student notice mentioning formal shoes compulsory and ID cards at all times.'
  ),
  (
    'dress_code',
    'Student Dress Code Notice (Issue Date Unknown)',
    'A separate student notice states: college uniform is mandatory every Monday and Tuesday, formal shoes are compulsory, institutional ID cards must be worn at all times on campus, and violations may result in fines and disciplinary action.',
    ARRAY['dress code', 'notice', 'fine', 'id card'],
    'USER_REPORTED'::public.source_type_enum,
    'Separate Student Notice (issue date currently unknown)',
    'PENDING_VERIFICATION'::public.verification_status_enum,
    'Differs slightly from general Code of Conduct regarding campus-wide all-times ID wearing and fine rules.'
  ),
  (
    'library',
    'Library Timings, Borrowing & Mandatory Exam Return Rule',
    'Reportedly open Monday–Saturday 9:00 AM to 5:30 PM with textbooks, reference books, newspapers, magazines, digital library computers, internet access, and previous-year question papers using the college ID card. Borrowing terms (unlimited books, 6 months duration, no late fine) are USER_REPORTED; however, the official Code of Conduct mandates that UG students must return all library books one month before final examinations.',
    ARRAY['library', 'books', 'timings', 'digital library'],
    'USER_REPORTED'::public.source_type_enum,
    'User-reported library details + Official Students'' Code of Conduct (pre-exam return rule)',
    'PENDING_VERIFICATION'::public.verification_status_enum,
    NULL
  ),
  (
    'hostel',
    'Girls'' Hostel Details (User Reported)',
    'On-campus Girls'' Hostel is reported for BCA students (estimated capacity 50–100; Boys'' hostel is not available). Reported annual fee is ₹5,000 including accommodation, 3 meals, Wi-Fi, study rooms, drinking water, washing facilities, security, and attached bathrooms. Curfew: leave from 9:00 AM, return by 6:00 PM; overnight leave requires written application plus warden and parent/guardian permission. Warden name/contact and exact meal timings are pending verification.',
    ARRAY['hostel', 'girls hostel', 'fee', 'curfew'],
    'USER_REPORTED'::public.source_type_enum,
    'Student/User supplied hostel details (awaiting official hostel policy document)',
    'USER_REPORTED'::public.verification_status_enum,
    NULL
  ),
  (
    'transport',
    'College Bus Transportation (User Reported)',
    'Free college bus service for students within Gokak (Monday–Saturday). Reported morning pickup at 8:30 AM and afternoon drop-off at 1:45 PM covering Gokak Bus Stand, Gokak Market Area, and Government Hospital. Contact the College Office for exact route confirmation.',
    ARRAY['bus', 'transport', 'gokak', 'timings'],
    'USER_REPORTED'::public.source_type_enum,
    'Student/User supplied transport details',
    'USER_REPORTED'::public.verification_status_enum,
    NULL
  ),
  (
    'infrastructure',
    'Campus Wi-Fi Availability Conflict',
    'CONFLICTING SOURCES: User-reported information states that free campus-wide Wi-Fi is unavailable to students, whereas the official college website (klebcagokak.com) advertises 24x7 internet access and free Wi-Fi connectivity in and around computer laboratories and campus premises. Confirm current student Wi-Fi scope with the college office/admin.',
    ARRAY['wifi', 'internet', 'lab', 'conflict'],
    'OFFICIAL_WEBSITE'::public.source_type_enum,
    'https://klebcagokak.com/ vs Student/User report',
    'CONFLICTING'::public.verification_status_enum,
    'Official website claims free Wi-Fi around labs/campus; user reports campus-wide student Wi-Fi unavailable.'
  ),
  (
    'student_support',
    'Grievance Redressal & Anti-Ragging Support (Conflicting Report)',
    'CONFLICTING SOURCES: User-reported notes state no dedicated grievance or anti-ragging committee exists, whereas klebcagokak.com publishes an active Grievance Portal and Anti-Ragging Committee & Squad (including Prof. Prashant Kivati, Miss Annapoorna Hiremath, Miss Akshata Pethe, and Mr. Malikjan Bagawan), and the Code of Conduct outlines grievance procedures. Students can ALWAYS report grievances or ragging incidents directly to the Principal, Anti-Ragging Committee, or the official website Grievance Portal.',
    ARRAY['grievance', 'anti-ragging', 'support', 'counselling', 'principal'],
    'OFFICIAL_WEBSITE'::public.source_type_enum,
    'https://klebcagokak.com/ & Students'' Code of Conduct vs User Report',
    'CONFLICTING'::public.verification_status_enum,
    'Students must always be directed to safe reporting channels (Principal, Anti-Ragging Squad, Grievance Portal).'
  ),
  (
    'fees',
    'BCA Fee & Scholarship Guidance (Pending Clarification)',
    'Reported BCA fee is ₹25,000, but whether this represents an annual or complete 3-year course fee is NOT yet confirmed. No college-specific scholarships are reported, while guidance for the State Scholarship Portal (SSP) government scholarship is available. Exact admission document list and additional exam/university fees require confirmation from the college office.',
    ARRAY['fees', 'admission', 'ssp', 'scholarship'],
    'USER_REPORTED'::public.source_type_enum,
    'User-reported admission & fee summary',
    'PENDING_VERIFICATION'::public.verification_status_enum,
    'Do not state whether ₹25,000 is annual or full-course until verified by Admin.'
  ),
  (
    'canteen',
    'Canteen & Campus Facilities',
    'Campus provides drinking water, separate boys'' and girls'' washrooms, first-aid, CCTV surveillance, security guards, smart boards/projectors, free student parking (2-wheeler & 4-wheeler), computer labs (open during classes and until 5:30 PM with faculty/lab-in-charge permission), and indoor/outdoor sports (Chess, Carrom, Table Tennis, Cricket). A campus canteen / food service is reported as NOT available.',
    ARRAY['canteen', 'parking', 'labs', 'sports', 'facilities'],
    'USER_REPORTED'::public.source_type_enum,
    'User-reported infrastructure & facilities notes',
    'USER_REPORTED'::public.verification_status_enum,
    NULL
  )
) AS seed_data(category, title, content, tags, source_type, source_reference, verification_status, conflict_note)
WHERE NOT EXISTS (SELECT 1 FROM public.knowledge_items LIMIT 1);
