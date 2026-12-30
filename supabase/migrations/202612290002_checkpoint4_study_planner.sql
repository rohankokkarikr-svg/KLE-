-- ============================================================================
-- CampusGenie — Migration 202612290002: Checkpoint 4 AI Study Planner & Syllabus Base
-- Tables: semesters, subjects, study_plans, study_tasks
-- Security: Strictly owner-isolated RLS on study_plans & study_tasks
-- ============================================================================

-- 1. Semesters Table (BCA 1..6 linked to courses & academic_years)
CREATE TABLE IF NOT EXISTS public.semesters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  academic_year_id uuid REFERENCES public.academic_years(id) ON DELETE SET NULL,
  semester_number int NOT NULL CHECK (semester_number BETWEEN 1 AND 6),
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (course_id, semester_number, academic_year_id)
);

CREATE INDEX IF NOT EXISTS idx_semesters_course_id ON public.semesters (course_id);
CREATE INDEX IF NOT EXISTS idx_semesters_academic_year_id ON public.semesters (academic_year_id);

DROP TRIGGER IF EXISTS trg_semesters_updated_at ON public.semesters;
CREATE TRIGGER trg_semesters_updated_at
  BEFORE UPDATE ON public.semesters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. Subjects Table (Academic year-scoped subjects with units & course outcomes)
CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  semester_id uuid NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  academic_year_id uuid REFERENCES public.academic_years(id) ON DELETE SET NULL,
  subject_code text NOT NULL,
  subject_name text NOT NULL,
  subject_type text NOT NULL DEFAULT 'theory' CHECK (
    subject_type IN ('theory', 'practical', 'language', 'elective', 'project')
  ),
  credits int DEFAULT 4,
  ia_marks int DEFAULT 20,
  exam_marks int DEFAULT 80,
  course_outcomes jsonb NOT NULL DEFAULT '[]'::jsonb,
  units jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  category text NOT NULL DEFAULT 'syllabus',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'UNIVERSITY_SYLLABUS',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subjects_course_id ON public.subjects (course_id);
CREATE INDEX IF NOT EXISTS idx_subjects_semester_id ON public.subjects (semester_id);
CREATE INDEX IF NOT EXISTS idx_subjects_academic_year_id ON public.subjects (academic_year_id);

DROP TRIGGER IF EXISTS trg_subjects_updated_at ON public.subjects;
CREATE TRIGGER trg_subjects_updated_at
  BEFORE UPDATE ON public.subjects
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Study Plans (Strictly owned per student)
CREATE TABLE IF NOT EXISTS public.study_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_title text NOT NULL,
  course_name text NOT NULL DEFAULT 'BCA',
  semester_number int NOT NULL CHECK (semester_number BETWEEN 1 AND 6),
  target_exam_date date NOT NULL,
  duration_days int NOT NULL CHECK (duration_days BETWEEN 1 AND 60),
  daily_available_hours numeric(4, 2) NOT NULL CHECK (daily_available_hours > 0 AND daily_available_hours <= 16),
  preferred_study_time text NOT NULL DEFAULT 'evening' CHECK (
    preferred_study_time IN ('morning', 'afternoon', 'evening', 'night')
  ),
  subjects jsonb NOT NULL DEFAULT '[]'::jsonb,
  difficult_subjects jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_raw_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_plans_user_created
  ON public.study_plans (user_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_study_plans_updated_at ON public.study_plans;
CREATE TRIGGER trg_study_plans_updated_at
  BEFORE UPDATE ON public.study_plans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. Study Tasks (Daily scheduled blocks inside a Study Plan)
CREATE TABLE IF NOT EXISTS public.study_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  study_plan_id uuid NOT NULL REFERENCES public.study_plans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  day_number int NOT NULL CHECK (day_number >= 1),
  day_label text NOT NULL,
  task_date date,
  subject_name text NOT NULL,
  start_time text NOT NULL,
  end_time text NOT NULL,
  topic text NOT NULL,
  activity text NOT NULL,
  task_type text NOT NULL DEFAULT 'concept' CHECK (
    task_type IN ('concept', 'revision', 'mock_exam', 'practice')
  ),
  priority text NOT NULL DEFAULT 'Medium' CHECK (priority IN ('High', 'Medium', 'Low')),
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  notes text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_tasks_plan_day
  ON public.study_tasks (study_plan_id, day_number, sort_order);
CREATE INDEX IF NOT EXISTS idx_study_tasks_user_date
  ON public.study_tasks (user_id, task_date);
CREATE INDEX IF NOT EXISTS idx_study_tasks_subject_id
  ON public.study_tasks (subject_id);

DROP TRIGGER IF EXISTS trg_study_tasks_updated_at ON public.study_tasks;
CREATE TRIGGER trg_study_tasks_updated_at
  BEFORE UPDATE ON public.study_tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Enable RLS & Least-Privilege Grants
ALTER TABLE public.semesters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_tasks ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.semesters, public.subjects, public.study_plans, public.study_tasks TO service_role;
GRANT SELECT ON public.semesters, public.subjects TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.semesters, public.subjects TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.study_plans, public.study_tasks TO authenticated;
REVOKE ALL ON public.study_plans, public.study_tasks FROM anon;

-- semesters policies
DROP POLICY IF EXISTS "Semesters readable publicly" ON public.semesters;
CREATE POLICY "Semesters readable publicly"
  ON public.semesters FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admins insert semesters" ON public.semesters;
CREATE POLICY "Admins insert semesters"
  ON public.semesters FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins update semesters" ON public.semesters;
CREATE POLICY "Admins update semesters"
  ON public.semesters FOR UPDATE TO authenticated USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins delete semesters" ON public.semesters;
CREATE POLICY "Admins delete semesters"
  ON public.semesters FOR DELETE TO authenticated USING ((SELECT private.is_admin()));

-- subjects policies
DROP POLICY IF EXISTS "Active subjects readable publicly" ON public.subjects;
CREATE POLICY "Active subjects readable publicly"
  ON public.subjects FOR SELECT TO anon, authenticated
  USING (is_active = true OR (SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins insert subjects" ON public.subjects;
CREATE POLICY "Admins insert subjects"
  ON public.subjects FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins update subjects" ON public.subjects;
CREATE POLICY "Admins update subjects"
  ON public.subjects FOR UPDATE TO authenticated USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
DROP POLICY IF EXISTS "Admins delete subjects" ON public.subjects;
CREATE POLICY "Admins delete subjects"
  ON public.subjects FOR DELETE TO authenticated USING ((SELECT private.is_admin()));

-- study_plans policies (Strictly owner-only; zero cross-student or admin visibility)
DROP POLICY IF EXISTS "Users select own study plans" ON public.study_plans;
CREATE POLICY "Users select own study plans"
  ON public.study_plans FOR SELECT TO authenticated
  USING ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Users insert own study plans" ON public.study_plans;
CREATE POLICY "Users insert own study plans"
  ON public.study_plans FOR INSERT TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()));

DROP POLICY IF EXISTS "Users update own study plans" ON public.study_plans;
CREATE POLICY "Users update own study plans"
  ON public.study_plans FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()))
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users delete own study plans" ON public.study_plans;
CREATE POLICY "Users delete own study plans"
  ON public.study_plans FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- study_tasks policies (Strictly owner-only matching plan ownership)
DROP POLICY IF EXISTS "Users select own study tasks" ON public.study_tasks;
CREATE POLICY "Users select own study tasks"
  ON public.study_tasks FOR SELECT TO authenticated
  USING (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.study_plans sp
      WHERE sp.id = study_plan_id AND sp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users insert own study tasks" ON public.study_tasks;
CREATE POLICY "Users insert own study tasks"
  ON public.study_tasks FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.study_plans sp
      WHERE sp.id = study_plan_id AND sp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users update own study tasks" ON public.study_tasks;
CREATE POLICY "Users update own study tasks"
  ON public.study_tasks FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id AND (SELECT private.is_active_user()))
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND EXISTS (
      SELECT 1 FROM public.study_plans sp
      WHERE sp.id = study_plan_id AND sp.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Users delete own study tasks" ON public.study_tasks;
CREATE POLICY "Users delete own study tasks"
  ON public.study_tasks FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- 6. Seed BCA Semesters 1..6 for current 2026-27 Academic Year
DO $$
DECLARE
  v_bca_id uuid;
  v_year_id uuid;
  s int;
BEGIN
  SELECT id INTO v_bca_id FROM public.courses WHERE code = 'BCA' LIMIT 1;
  SELECT id INTO v_year_id FROM public.academic_years WHERE is_current = true LIMIT 1;

  IF v_bca_id IS NOT NULL THEN
    FOR s IN 1..6 LOOP
      INSERT INTO public.semesters (course_id, academic_year_id, semester_number, title)
      VALUES (v_bca_id, v_year_id, s, 'BCA Semester ' || s)
      ON CONFLICT (course_id, semester_number, academic_year_id) DO NOTHING;
    END LOOP;
  END IF;
END $$;
