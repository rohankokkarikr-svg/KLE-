-- ============================================================================
-- CampusGenie — Migration 0001: Extensions, Enums, Core Auth, Profiles & RLS
-- Target Institution: KLE Society's College of BCA, Gokak
-- Security Checklist Applied:
--   1. Never use user_metadata in RLS or authz checks.
--   2. Never use auth.role(); always use TO authenticated / TO anon + (select auth.uid()).
--   3. Keep SECURITY DEFINER helper in private schema with search_path = ''.
--   4. Protect role & is_active against client self-escalation via BEFORE UPDATE trigger.
--   5. Explicit least-privilege GRANTs for exposed tables.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector SCHEMA extensions;

-- Private schema for internal RLS helpers (not exposed by PostgREST Data API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Domain Enums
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

-- Timestamp auto-update trigger function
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

-- Academic Years & Courses (referenced by profiles)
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

-- Profiles table linked 1:1 with auth.users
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

-- Private admin & active-user helper (runs in private schema, checks auth.uid() explicitly)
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

-- Prevent non-admin users from self-escalating role or reactivating deactivated accounts
-- IMPORTANT: Must remain SECURITY INVOKER so current_user reflects the calling role ('authenticated', 'service_role', or 'postgres')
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

-- Sync new Supabase Auth signups into public.profiles
-- SECURITY CRITICAL: Always forces role = 'student'. Never trusts raw_user_meta_data->>'role'.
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
    id,
    email,
    full_name,
    role,
    usn,
    course_id,
    semester_number,
    division
  )
  VALUES (
    NEW.id,
    NEW.email,
    raw_name,
    'student',
    raw_usn,
    default_bca_id,
    raw_sem,
    raw_div
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Enable RLS & Apply Explicit Policies
ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Grants for Data API access (governed by RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON public.academic_years, public.courses, public.profiles TO service_role;
GRANT SELECT ON public.academic_years, public.courses TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.academic_years, public.courses TO authenticated;
GRANT SELECT, UPDATE ON public.profiles TO authenticated;
REVOKE ALL ON public.profiles FROM anon;

-- academic_years policies
DROP POLICY IF EXISTS "Academic years readable by anyone" ON public.academic_years;
CREATE POLICY "Academic years readable by anyone"
  ON public.academic_years FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins manage academic years" ON public.academic_years;
CREATE POLICY "Admins manage academic years"
  ON public.academic_years FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- courses policies
DROP POLICY IF EXISTS "Active courses readable publicly" ON public.courses;
CREATE POLICY "Active courses readable publicly"
  ON public.courses FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Admins manage courses" ON public.courses;
CREATE POLICY "Admins manage courses"
  ON public.courses FOR ALL
  TO authenticated
  USING ((SELECT private.is_admin()))
  WITH CHECK ((SELECT private.is_admin()));

-- profiles policies (Strict user isolation + Admin Student Management)
DROP POLICY IF EXISTS "Users read own profile or admin reads all" ON public.profiles;
CREATE POLICY "Users read own profile or admin reads all"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = id
    OR (SELECT private.is_admin())
  );

DROP POLICY IF EXISTS "Users update own profile or admin updates all" ON public.profiles;
CREATE POLICY "Users update own profile or admin updates all"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = id
    OR (SELECT private.is_admin())
  )
  WITH CHECK (
    (SELECT auth.uid()) = id
    OR (SELECT private.is_admin())
  );
