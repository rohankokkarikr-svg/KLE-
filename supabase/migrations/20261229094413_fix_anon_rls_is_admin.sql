
-- ============================================================================
-- CampusGenie — Migration 20261229094413: Fix `permission denied for function is_admin`
-- Root cause: Public-readable tables (courses, subjects, events, announcements,
-- faculty) previously defined SELECT policies with `TO anon, authenticated` and
-- `OR (SELECT private.is_admin())`. Because `anon` intentionally lacks access
-- to `private.is_admin()`, Postgres raised `permission denied for function is_admin`
-- on anonymous queries.
-- Fix: Split SELECT policies cleanly per role (`TO anon` without private helpers,
-- and `TO authenticated` with `(SELECT private.is_admin())`).
-- ============================================================================

-- Re-affirm private helper grants for authenticated and service_role only
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_active_user() TO authenticated, service_role;

-- 1. public.courses
DROP POLICY IF EXISTS "Active courses readable publicly" ON public.courses;
DROP POLICY IF EXISTS "Anon read active courses" ON public.courses;
DROP POLICY IF EXISTS "Authenticated read active or admin courses" ON public.courses;
CREATE POLICY "Anon read active courses"
  ON public.courses FOR SELECT
  TO anon
  USING (is_active = true);
CREATE POLICY "Authenticated read active or admin courses"
  ON public.courses FOR SELECT
  TO authenticated
  USING (is_active = true OR (SELECT private.is_admin()));

-- 2. public.subjects
DROP POLICY IF EXISTS "Active subjects readable publicly" ON public.subjects;
DROP POLICY IF EXISTS "Anon read active subjects" ON public.subjects;
DROP POLICY IF EXISTS "Authenticated read active or admin subjects" ON public.subjects;
CREATE POLICY "Anon read active subjects"
  ON public.subjects FOR SELECT
  TO anon
  USING (is_active = true);
CREATE POLICY "Authenticated read active or admin subjects"
  ON public.subjects FOR SELECT
  TO authenticated
  USING (is_active = true OR (SELECT private.is_admin()));

-- 3. public.events
DROP POLICY IF EXISTS "Read published or admin events" ON public.events;
DROP POLICY IF EXISTS "Anon read published events" ON public.events;
DROP POLICY IF EXISTS "Authenticated read published or admin events" ON public.events;
CREATE POLICY "Anon read published events"
  ON public.events FOR SELECT
  TO anon
  USING (is_published = true);
CREATE POLICY "Authenticated read published or admin events"
  ON public.events FOR SELECT
  TO authenticated
  USING (is_published = true OR (SELECT private.is_admin()));

-- 4. public.announcements
DROP POLICY IF EXISTS "Read published or admin announcements" ON public.announcements;
DROP POLICY IF EXISTS "Anon read published announcements" ON public.announcements;
DROP POLICY IF EXISTS "Authenticated read published or admin announcements" ON public.announcements;
CREATE POLICY "Anon read published announcements"
  ON public.announcements FOR SELECT
  TO anon
  USING (is_published = true);
CREATE POLICY "Authenticated read published or admin announcements"
  ON public.announcements FOR SELECT
  TO authenticated
  USING (is_published = true OR (SELECT private.is_admin()));

-- 5. public.faculty
DROP POLICY IF EXISTS "Read active faculty" ON public.faculty;
DROP POLICY IF EXISTS "Anon read active faculty" ON public.faculty;
DROP POLICY IF EXISTS "Authenticated read active or admin faculty" ON public.faculty;
CREATE POLICY "Anon read active faculty"
  ON public.faculty FOR SELECT
  TO anon
  USING (is_active = true);
CREATE POLICY "Authenticated read active or admin faculty"
  ON public.faculty FOR SELECT
  TO authenticated
  USING (is_active = true OR (SELECT private.is_admin()));
