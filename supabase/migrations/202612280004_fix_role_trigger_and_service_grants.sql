-- ============================================================================
-- CampusGenie — Migration 0004: Security Fix for Role Escalation Trigger
-- + Explicit service_role Grants for New Supabase Projects
-- ============================================================================

-- 1. Fix protect_profile_privileged_columns() to run as SECURITY INVOKER
--    Previously SECURITY DEFINER caused current_user to evaluate as 'postgres'
--    for every caller! Running as INVOKER preserves the true PostgREST role
--    ('authenticated' vs 'service_role' vs 'postgres').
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

-- 2. Explicit grants for service_role (required on new Supabase projects
--    where automatic public schema grants are disabled by default)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_active_user() TO authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
