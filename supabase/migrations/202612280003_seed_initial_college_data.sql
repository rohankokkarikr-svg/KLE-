-- ============================================================================
-- CampusGenie — Migration 0003: Initial Verified, User-Reported & Conflicting
-- Seed Data for KLE Society's College of BCA, Gokak
-- ============================================================================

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
  3,
  6,
  3,
  'PUC / 10+2 or equivalent from a recognized board',
  25000.00,
  'unknown',
  'SEP',
  'courses',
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
  'Gokak',
  'Karnataka',
  '591307',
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
  'OFFICIAL_WEBSITE',
  'https://klebcagokak.com/',
  'VERIFIED_OFFICIAL'
WHERE NOT EXISTS (SELECT 1 FROM public.college_profile);

-- Seed core institutional knowledge records with strict provenance & conflicts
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
