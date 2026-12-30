-- ============================================================================
-- CampusGenie — Migration 202612290003: Checkpoint 5 Events, Announcements,
-- Resources, Policies, Faculty & Campus Facilities
-- ============================================================================

-- 1. Departments & Faculty
CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  code text UNIQUE NOT NULL,
  description text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'OFFICIAL_WEBSITE',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'VERIFIED_OFFICIAL',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.faculty (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  department_id uuid REFERENCES public.departments(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  designation text NOT NULL,
  qualification text,
  email text,
  phone text,
  special_roles jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_teaching boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  category text NOT NULL DEFAULT 'faculty',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'OFFICIAL_WEBSITE',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'VERIFIED_OFFICIAL',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_faculty_department_id ON public.faculty (department_id);

-- 2. Academic Calendars, Examinations & Academic Resources
CREATE TABLE IF NOT EXISTS public.academic_calendars (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id uuid REFERENCES public.academic_years(id) ON DELETE SET NULL,
  semester_id uuid REFERENCES public.semesters(id) ON DELETE SET NULL,
  semester_number int CHECK (semester_number BETWEEN 1 AND 6),
  title text NOT NULL,
  event_type text NOT NULL CHECK (
    event_type IN ('term_start', 'ia_exam', 'practical_exam', 'semester_exam', 'holiday', 'submission', 'general')
  ),
  start_date date,
  end_date date,
  description text NOT NULL,
  is_published boolean NOT NULL DEFAULT true,
  category text NOT NULL DEFAULT 'academic_calendar',
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academic_calendars_year_sem
  ON public.academic_calendars (academic_year_id, semester_id);

CREATE TABLE IF NOT EXISTS public.examinations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id uuid REFERENCES public.academic_years(id) ON DELETE SET NULL,
  semester_id uuid REFERENCES public.semesters(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  exam_type text NOT NULL CHECK (exam_type IN ('IA_1', 'IA_2', 'PRACTICAL', 'SEMESTER_END')),
  title text NOT NULL,
  exam_date date,
  start_time text,
  end_time text,
  venue text,
  is_published boolean NOT NULL DEFAULT false,
  category text NOT NULL DEFAULT 'examinations',
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'OFFICIAL_DOCUMENT',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_examinations_year_sem_sub
  ON public.examinations (academic_year_id, semester_id, subject_id);

CREATE TABLE IF NOT EXISTS public.academic_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  semester_id uuid REFERENCES public.semesters(id) ON DELETE SET NULL,
  academic_year_id uuid REFERENCES public.academic_years(id) ON DELETE SET NULL,
  semester_number int CHECK (semester_number BETWEEN 1 AND 6),
  resource_type text NOT NULL CHECK (
    resource_type IN ('syllabus', 'question_paper', 'notes', 'lab_manual', 'reference')
  ),
  title text NOT NULL,
  description text NOT NULL,
  file_path text,
  external_url text,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_published boolean NOT NULL DEFAULT true,
  category text NOT NULL DEFAULT 'academic_resources',
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'UNIVERSITY_SYLLABUS',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'VERIFIED_OFFICIAL',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_academic_resources_sem_sub
  ON public.academic_resources (semester_id, subject_id, academic_year_id);
CREATE INDEX IF NOT EXISTS idx_academic_resources_uploaded_by
  ON public.academic_resources (uploaded_by);

-- 3. Events & Announcements
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  slug text UNIQUE NOT NULL,
  category text NOT NULL CHECK (
    category IN ('technical', 'coding', 'hackathon', 'workshop', 'seminar', 'sports', 'nss', 'academic', 'other')
  ),
  description text NOT NULL,
  venue text NOT NULL,
  start_date timestamptz NOT NULL,
  end_date timestamptz,
  registration_deadline timestamptz,
  registration_url text,
  organizer text NOT NULL DEFAULT 'KLE BCA Gokak',
  eligibility text DEFAULT 'All BCA Students',
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'ADMIN_ENTRY',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'VERIFIED_OFFICIAL',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_published_start ON public.events (is_published, start_date);
CREATE INDEX IF NOT EXISTS idx_events_created_by ON public.events (created_by);

CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL,
  category text NOT NULL CHECK (
    category IN ('general', 'academic', 'exam', 'holiday', 'placement', 'scholarship', 'urgent')
  ),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent')),
  attachment_url text,
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'ADMIN_ENTRY',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'VERIFIED_OFFICIAL',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_announcements_published ON public.announcements (is_published, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_announcements_created_by ON public.announcements (created_by);

-- 4. Facilities, Hostel, Transport, Sports & Normalized Policy Tables
CREATE TABLE IF NOT EXISTS public.facilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  facility_type text NOT NULL CHECK (
    facility_type IN ('lab', 'library', 'wifi', 'canteen', 'parking', 'infrastructure', 'support', 'other')
  ),
  availability_status text NOT NULL DEFAULT 'available' CHECK (
    availability_status IN ('available', 'unavailable', 'conflicting', 'conditional')
  ),
  timings text,
  location text,
  rules text,
  category text NOT NULL DEFAULT 'facilities',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'USER_REPORTED',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hostel_information (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hostel_name text NOT NULL,
  eligibility text NOT NULL,
  boys_hostel_available boolean NOT NULL DEFAULT false,
  estimated_capacity text NOT NULL,
  annual_fee_inr numeric(10, 2),
  included_amenities jsonb NOT NULL DEFAULT '[]'::jsonb,
  curfew_timings text NOT NULL,
  leave_policy text NOT NULL,
  visitor_policy text NOT NULL,
  required_documents jsonb NOT NULL DEFAULT '[]'::jsonb,
  warden_name text,
  warden_contact text,
  meal_timings text,
  category text NOT NULL DEFAULT 'hostel',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'USER_REPORTED',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transport_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_name text NOT NULL,
  area_covered text NOT NULL,
  morning_pickup_time text NOT NULL,
  afternoon_drop_time text NOT NULL,
  pickup_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  operating_days text NOT NULL DEFAULT 'Monday - Saturday',
  fee_info text NOT NULL,
  contact_info text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  category text NOT NULL DEFAULT 'transport',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'USER_REPORTED',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sports_facilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sport_name text UNIQUE NOT NULL,
  sport_type text NOT NULL CHECK (sport_type IN ('indoor', 'outdoor')),
  venue text NOT NULL,
  equipment_provided boolean NOT NULL DEFAULT true,
  coaching_available boolean NOT NULL DEFAULT false,
  competition_levels jsonb NOT NULL DEFAULT '[]'::jsonb,
  category text NOT NULL DEFAULT 'sports',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'USER_REPORTED',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.college_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_group text NOT NULL,
  penalty_info text,
  category text NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL,
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL,
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.attendance_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_percentage numeric(5, 2) NOT NULL DEFAULT 75.00,
  condonation_allowed boolean NOT NULL DEFAULT true,
  condonation_fee_inr numeric(10, 2),
  approval_authority text NOT NULL DEFAULT 'Principal',
  is_discretionary boolean NOT NULL DEFAULT true,
  category text NOT NULL DEFAULT 'attendance',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL,
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL,
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.hostel_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL DEFAULT 'hostel',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'USER_REPORTED',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.library_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opening_time text,
  closing_time text,
  pre_exam_return_rule text NOT NULL,
  category text NOT NULL DEFAULT 'library',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL,
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL,
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transport_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL DEFAULT 'transport',
  title text NOT NULL,
  content text NOT NULL,
  source_type public.source_type_enum NOT NULL DEFAULT 'USER_REPORTED',
  source_reference text NOT NULL,
  verification_status public.verification_status_enum NOT NULL DEFAULT 'USER_REPORTED',
  date_collected timestamptz NOT NULL DEFAULT now(),
  last_updated_date timestamptz NOT NULL DEFAULT now(),
  effective_date date,
  expiry_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS & Least-Privilege Grants across all Checkpoint 5 tables
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'departments', 'faculty', 'academic_calendars', 'examinations',
    'academic_resources', 'events', 'announcements', 'facilities',
    'hostel_information', 'transport_routes', 'sports_facilities',
    'college_rules', 'attendance_policies', 'hostel_policies',
    'library_policies', 'transport_policies'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('GRANT ALL ON public.%I TO service_role;', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated;', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon;', tbl);
    EXECUTE format(
      'DROP POLICY IF EXISTS "Admins insert %1$s" ON public.%1$I;
       CREATE POLICY "Admins insert %1$s" ON public.%1$I FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_admin()));
       DROP POLICY IF EXISTS "Admins update %1$s" ON public.%1$I;
       CREATE POLICY "Admins update %1$s" ON public.%1$I FOR UPDATE TO authenticated USING ((SELECT private.is_admin())) WITH CHECK ((SELECT private.is_admin()));
       DROP POLICY IF EXISTS "Admins delete %1$s" ON public.%1$I;
       CREATE POLICY "Admins delete %1$s" ON public.%1$I FOR DELETE TO authenticated USING ((SELECT private.is_admin()));',
      tbl
    );
  END LOOP;
END $$;

-- Public & Authenticated SELECT Policies (separated cleanly to avoid multiple permissive SELECTs)
GRANT SELECT ON public.events, public.announcements, public.departments, public.faculty TO anon;

DROP POLICY IF EXISTS "Read published or admin events" ON public.events;
CREATE POLICY "Read published or admin events" ON public.events FOR SELECT TO anon, authenticated
  USING (is_published = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Read published or admin announcements" ON public.announcements;
CREATE POLICY "Read published or admin announcements" ON public.announcements FOR SELECT TO anon, authenticated
  USING (is_published = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Read departments" ON public.departments;
CREATE POLICY "Read departments" ON public.departments FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Read active faculty" ON public.faculty;
CREATE POLICY "Read active faculty" ON public.faculty FOR SELECT TO anon, authenticated
  USING (is_active = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Read published calendars" ON public.academic_calendars;
CREATE POLICY "Read published calendars" ON public.academic_calendars FOR SELECT TO authenticated
  USING (is_published = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Read published exams" ON public.examinations;
CREATE POLICY "Read published exams" ON public.examinations FOR SELECT TO authenticated
  USING (is_published = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Read published resources" ON public.academic_resources;
CREATE POLICY "Read published resources" ON public.academic_resources FOR SELECT TO authenticated
  USING (is_published = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Read facilities" ON public.facilities;
CREATE POLICY "Read facilities" ON public.facilities FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read hostel info" ON public.hostel_information;
CREATE POLICY "Read hostel info" ON public.hostel_information FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read transport routes" ON public.transport_routes;
CREATE POLICY "Read transport routes" ON public.transport_routes FOR SELECT TO authenticated
  USING (is_active = true OR (SELECT private.is_admin()));

DROP POLICY IF EXISTS "Read sports facilities" ON public.sports_facilities;
CREATE POLICY "Read sports facilities" ON public.sports_facilities FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read college rules" ON public.college_rules;
CREATE POLICY "Read college rules" ON public.college_rules FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read attendance policies" ON public.attendance_policies;
CREATE POLICY "Read attendance policies" ON public.attendance_policies FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read hostel policies" ON public.hostel_policies;
CREATE POLICY "Read hostel policies" ON public.hostel_policies FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read library policies" ON public.library_policies;
CREATE POLICY "Read library policies" ON public.library_policies FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Read transport policies" ON public.transport_policies;
CREATE POLICY "Read transport policies" ON public.transport_policies FOR SELECT TO authenticated USING (true);

-- ============================================================================
-- Seed Authentic Initial Records for KLE Society's College of BCA, Gokak
-- ============================================================================

INSERT INTO public.departments (name, code, description, source_type, source_reference, verification_status)
VALUES (
  'Department of Computer Applications',
  'BCA',
  'Offers 3-year (6-semester) Bachelor of Computer Applications under Rani Channamma University SEP curriculum across 3 divisions.',
  'OFFICIAL_WEBSITE',
  'https://klebcagokak.com/',
  'VERIFIED_OFFICIAL'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.faculty (
  department_id, full_name, designation, qualification, special_roles, is_teaching,
  title, content, source_type, source_reference, verification_status
)
SELECT
  d.id, v.full_name, v.designation, v.qualification, v.special_roles::jsonb, v.is_teaching,
  v.full_name || ' — ' || v.designation,
  v.full_name || ' (' || COALESCE(v.qualification, 'Faculty') || '), ' || v.designation || ' at KLE Society''s College of BCA, Gokak.',
  'OFFICIAL_WEBSITE'::public.source_type_enum,
  'https://klebcagokak.com/index.php/faculty/',
  'VERIFIED_OFFICIAL'::public.verification_status_enum
FROM public.departments d,
(VALUES
  ('Prof. Prashant M. Kivati', 'Principal', 'B.E., M.Tech in CSE', '["Principal", "Anti-Ragging Committee"]', true),
  ('Prof. Malikjan N. Bagawan', 'Lecturer & Co-Ordinator', 'B.E., M.Tech in CSE', '["Coordinator", "Anti-Ragging Squad"]', true),
  ('Prof. Akshay Hiremath', 'Lecturer', 'MCA', '[]', true),
  ('Prof. Akshata Pethe', 'Lecturer', 'MCA', '["Anti-Ragging Committee"]', true),
  ('Prof. Krutika Lakkannavar', 'Lecturer', 'M.Sc, B.Ed in Mathematics', '[]', true),
  ('Prof. Shruti Badode', 'Lecturer', 'M.A., B.Ed', '[]', true),
  ('Prof. Suprita Walvekar', 'Lecturer', 'MCA', '[]', true),
  ('Prof. Akshata Vantagodi', 'Lecturer', 'MCA', '[]', true),
  ('Pramod R. Kugatoli', 'Lecturer', 'MCA', '[]', true),
  ('Aishwarya R. Desai', 'Lecturer', 'MCA', '[]', true),
  ('Vinod Suresh Jain', 'Lecturer', 'MCA', '[]', true),
  ('Mr. Ravindra Bennoli', 'Lab Instructor', 'Diploma in CS', '[]', false),
  ('Sidarayi Nayak', 'Librarian', 'MLISc', '["Library"]', false)
) AS v(full_name, designation, qualification, special_roles, is_teaching)
WHERE d.code = 'BCA'
  AND NOT EXISTS (SELECT 1 FROM public.faculty);

INSERT INTO public.academic_resources (
  semester_number, resource_type, title, description, external_url,
  content, source_type, source_reference, verification_status
)
SELECT
  NULL,
  'syllabus',
  'RCUB Official BCA SEP Syllabus (Semesters 1–6)',
  'Official State Education Policy (SEP) Bachelor of Computer Applications syllabus published by Rani Channamma University, Belagavi and followed by KLE BCA Gokak.',
  'https://rcub.ac.in/uploads/pdf/Syllabus/UG_SEP_Syllabus_1_to_6/BCA.pdf',
  'Official RCUB SEP BCA Syllabus covering Semesters 1 to 6.',
  'UNIVERSITY_SYLLABUS',
  'https://rcub.ac.in/uploads/pdf/Syllabus/UG_SEP_Syllabus_1_to_6/BCA.pdf',
  'VERIFIED_OFFICIAL'
WHERE NOT EXISTS (SELECT 1 FROM public.academic_resources);

INSERT INTO public.academic_calendars (
  title, event_type, description, content, source_type, source_reference, verification_status
)
SELECT
  'Internal Assessment Structure (2 IAs per Semester)',
  'ia_exam',
  'Each semester includes 2 Internal Assessment examinations and separate practical examinations. Exact dates are published by Admin circulars.',
  '2 IA examinations per semester + separate practical exams; minimum 75% attendance per subject required.',
  'USER_REPORTED',
  'User-supplied academic info + Code of Conduct',
  'PENDING_VERIFICATION'
WHERE NOT EXISTS (SELECT 1 FROM public.academic_calendars);

INSERT INTO public.announcements (
  title, content, category, priority, is_published, source_type, source_reference, verification_status
)
SELECT * FROM (VALUES
  (
    'Dress Code & ID Card Compliance Reminder',
    'Per the KLE BBA & BCA Students'' Code of Conduct: uniform (blazer & shoes) on Monday–Tuesday, formal dress on Wednesday–Thursday, casual dress on Friday–Saturday, and photo ID card during classes & practicals. A separate notice mentions formal shoes compulsory and ID cards at all times (issue date pending verification).',
    'general',
    'important',
    true,
    'OFFICIAL_DOCUMENT'::public.source_type_enum,
    'Students'' Code of Conduct & Student Notice',
    'VERIFIED_OFFICIAL'::public.verification_status_enum
  ),
  (
    'Official RCUB SEP BCA Curriculum Active',
    'KLE Society''s College of BCA, Gokak follows the Rani Channamma University (RCUB) SEP BCA syllabus across Semesters 1–6.',
    'academic',
    'normal',
    true,
    'UNIVERSITY_SYLLABUS'::public.source_type_enum,
    'https://rcub.ac.in/uploads/pdf/Syllabus/UG_SEP_Syllabus_1_to_6/BCA.pdf',
    'VERIFIED_OFFICIAL'::public.verification_status_enum
  )
) AS a(title, content, category, priority, is_published, source_type, source_reference, verification_status)
WHERE NOT EXISTS (SELECT 1 FROM public.announcements);

INSERT INTO public.facilities (
  name, facility_type, availability_status, timings, location, rules,
  title, content, source_type, source_reference, verification_status
)
VALUES
  (
    'Computer Laboratories',
    'lab',
    'conditional',
    'Regular classes & after 1:30 PM until 5:30 PM (Mon–Sat)',
    'Academic Block, KLE BCA Gokak',
    'Permission from a faculty member or lab in-charge is required for use after 1:30 PM.',
    'Computer Laboratories',
    'Computer labs open during regular classes and after 1:30 PM up to 5:30 PM with faculty or lab in-charge permission.',
    'USER_REPORTED',
    'User-supplied lab info + klebcagokak.com',
    'USER_REPORTED'
  ),
  (
    'College Library',
    'library',
    'available',
    '9:00 AM – 5:30 PM (Mon–Sat)',
    'Main Campus',
    'College ID card required. Reportedly 6-month borrowing with no late fine (USER_REPORTED), BUT official Code of Conduct requires returning all books 1 month before final examinations.',
    'College Library',
    'Textbooks, reference books, newspapers, magazines, digital library, internet access, and previous-year question papers.',
    'USER_REPORTED',
    'User-supplied library info + Students'' Code of Conduct',
    'PENDING_VERIFICATION'
  ),
  (
    'Campus Wi-Fi Connectivity',
    'wifi',
    'conflicting',
    'Pending verification',
    'Campus / Computer Labs',
    'Official website claims 24x7 internet & free Wi-Fi around labs/campus; user reports free campus-wide Wi-Fi unavailable.',
    'Campus Wi-Fi (Conflicting Sources)',
    'CONFLICTING: Website advertises free Wi-Fi in and around labs; user reports campus-wide student Wi-Fi is unavailable.',
    'OFFICIAL_WEBSITE',
    'https://klebcagokak.com/ vs Student Report',
    'CONFLICTING'
  ),
  (
    'College Canteen',
    'canteen',
    'unavailable',
    'Not available',
    'Campus',
    'On-campus canteen and food service are reported as not available.',
    'Campus Canteen Status',
    'No campus canteen or food service is available according to user-reported campus information.',
    'USER_REPORTED',
    'User-reported facilities info',
    'USER_REPORTED'
  ),
  (
    'Student Parking',
    'parking',
    'available',
    'College hours (Mon–Sat)',
    'Campus Parking Zone',
    'Free two-wheeler and four-wheeler parking reported for students.',
    'Student Parking',
    'Two-wheeler and four-wheeler parking available on campus, reported free for students.',
    'USER_REPORTED',
    'User-reported facilities info',
    'USER_REPORTED'
  ),
  (
    'Student Support, Grievance & Anti-Ragging',
    'support',
    'conflicting',
    'Office Hours (9:30 AM – 5:30 PM)',
    'Principal Office & Online Grievance Portal',
    'Always approach the Principal, Anti-Ragging Committee, or official website Grievance Portal for any grievance or ragging issue.',
    'Student Support, Counselling & Safety',
    'Student counselling and lost-and-found available. Conflicting committee claim resolved safely: klebcagokak.com lists active Grievance Portal & Anti-Ragging Squad.',
    'OFFICIAL_WEBSITE',
    'https://klebcagokak.com/ & Code of Conduct',
    'CONFLICTING'
  )
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.hostel_information (
  hostel_name, eligibility, boys_hostel_available, estimated_capacity, annual_fee_inr,
  included_amenities, curfew_timings, leave_policy, visitor_policy, required_documents,
  title, content, source_type, source_reference, verification_status
)
SELECT
  'KLE BCA Gokak Girls'' Hostel',
  'BCA Female Students Only (Inside Campus)',
  false,
  '50–100 students',
  5000.00,
  '["Accommodation", "3 Meals (Breakfast, Lunch, Dinner)", "Wi-Fi", "Study Rooms", "Drinking Water", "Washing Facilities", "Security", "Attached Bathrooms"]'::jsonb,
  'May leave from 9:00 AM; must return by 6:00 PM',
  'Overnight leave requires written application submitted to Hostel Warden with Warden and compulsory Parent/Guardian permission.',
  'Parents or visitors may meet students with Hostel Warden permission.',
  '["College admission receipt", "College ID card", "Aadhaar card", "Passport-size photographs", "Parent/guardian details"]'::jsonb,
  'Girls'' Hostel Information (User Reported)',
  'On-campus Girls'' Hostel (Boys'' hostel not available). Reported ₹5,000/year including accommodation, 3 meals, Wi-Fi, study rooms, security & attached bathrooms. Warden contact and exact meal timings pending verification.',
  'USER_REPORTED',
  'User-supplied hostel information',
  'USER_REPORTED'
WHERE NOT EXISTS (SELECT 1 FROM public.hostel_information);

INSERT INTO public.transport_routes (
  route_name, area_covered, morning_pickup_time, afternoon_drop_time,
  pickup_points, operating_days, fee_info, contact_info,
  title, content, source_type, source_reference, verification_status
)
SELECT
  'Gokak Local Student Bus',
  'Gokak Municipal Limits Only',
  '8:30 AM',
  '1:45 PM',
  '["Gokak Bus Stand", "Gokak Market Area", "Government Hospital"]'::jsonb,
  'Monday – Saturday',
  'Free for students (no separate transport fee reported)',
  'College Office (08332-228650)',
  'College Bus Service — Gokak (User Reported)',
  'Free bus service for students within Gokak: 8:30 AM pickup, 1:45 PM drop-off across Gokak Bus Stand, Market Area, and Government Hospital.',
  'USER_REPORTED',
  'User-supplied transport info',
  'USER_REPORTED'
WHERE NOT EXISTS (SELECT 1 FROM public.transport_routes);

INSERT INTO public.sports_facilities (
  sport_name, sport_type, venue, equipment_provided, coaching_available, competition_levels,
  title, content, source_type, source_reference, verification_status
)
VALUES
  ('Cricket', 'outdoor', 'College Campus Cricket Ground', true, false, '["Annual Sports", "Selection Trials", "Inter-College", "University Level"]'::jsonb, 'Outdoor Cricket Ground', 'On-campus cricket ground with equipment provided; no dedicated coaching reported.', 'USER_REPORTED', 'User-supplied sports info', 'USER_REPORTED'),
  ('Chess', 'indoor', 'Indoor Sports Area', true, false, '["Annual Sports", "Inter-College", "University Level"]'::jsonb, 'Indoor Chess', 'Indoor chess equipment provided for student recreation and competitions.', 'USER_REPORTED', 'User-supplied sports info', 'USER_REPORTED'),
  ('Carrom', 'indoor', 'Indoor Sports Area', true, false, '["Annual Sports", "Inter-College"]'::jsonb, 'Indoor Carrom', 'Carrom boards and equipment provided for students.', 'USER_REPORTED', 'User-supplied sports info', 'USER_REPORTED'),
  ('Table Tennis', 'indoor', 'Indoor Sports Area', true, false, '["Annual Sports", "Inter-College", "University Level"]'::jsonb, 'Indoor Table Tennis', 'Table tennis tables and equipment provided; certificates and awards for competitions.', 'USER_REPORTED', 'User-supplied sports info', 'USER_REPORTED')
ON CONFLICT (sport_name) DO NOTHING;

INSERT INTO public.attendance_policies (
  min_percentage, condonation_allowed, condonation_fee_inr, approval_authority, is_discretionary,
  title, content, source_type, source_reference, verification_status
)
SELECT
  75.00, true, 500.00, 'Principal', true,
  'Attendance & Condonation Policy',
  'Minimum 75% attendance separately in every subject for IA and semester exam eligibility (VERIFIED_OFFICIAL). Condonation application in writing to Principal before exams (reported ₹500/sem, discretionary, not guaranteed — USER_REPORTED).',
  'OFFICIAL_DOCUMENT',
  'Students'' Code of Conduct + User-reported condonation info',
  'PENDING_VERIFICATION'
WHERE NOT EXISTS (SELECT 1 FROM public.attendance_policies);
