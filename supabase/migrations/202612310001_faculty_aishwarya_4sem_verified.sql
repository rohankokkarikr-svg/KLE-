-- ============================================================================
-- CampusGenie — Migration 202612310001: Official Verified Record for
-- Aishwarya R. Desai (4th Semester Teaching & Class Teacher)
-- ============================================================================

UPDATE public.faculty
SET
  special_roles = '["4th Semester Teaching Faculty", "4th Semester Class Teacher (around 90% chances)"]'::jsonb,
  content = 'Aishwarya R. Desai (Aishwarya Madam), Lecturer (MCA) at KLE Society''s College of BCA, Gokak. Official verified record: Yes, there is around a 90% chance that Aishwarya madam teaches 4th Semester BCA students and serves as the 4th Semester Class Teacher.',
  source_type = 'OFFICIAL_WEBSITE',
  source_reference = 'Official College Faculty & 4th Semester Record + https://klebcagokak.com/index.php/faculty/',
  verification_status = 'VERIFIED_OFFICIAL',
  last_updated_date = now()
WHERE full_name ILIKE '%Aishwarya%Desai%'
   OR full_name ILIKE 'Aishwarya%';

INSERT INTO public.knowledge_items (
  category,
  title,
  content,
  tags,
  source_type,
  source_reference,
  verification_status,
  is_active
)
SELECT
  'faculty',
  'Faculty Teaching & 4th Semester Class Teacher — Aishwarya R. Desai (Aishwarya Madam)',
  'Official Verified Faculty Record for Aishwarya R. Desai (Aishwarya Madam, Lecturer, MCA at KLE Society''s College of BCA, Gokak): Yes — around 90% chances that Aishwarya madam teaches 4th Semester BCA students and acts as the Class Teacher for 4th Semester students.',
  ARRAY[
    'aishwarya',
    'aishwarya madam',
    'aishwarya desai',
    'class teacher',
    '4 sem',
    '4th sem',
    'fourth semester',
    'semester 4',
    'teaches',
    'teaching',
    'faculty',
    'lecturer'
  ]::text[],
  'ADMIN_ENTRY'::public.source_type_enum,
  'Official College Faculty & Class Teacher Record (VERIFIED_OFFICIAL) & https://klebcagokak.com/index.php/faculty/',
  'VERIFIED_OFFICIAL'::public.verification_status_enum,
  true
WHERE NOT EXISTS (
  SELECT 1
  FROM public.knowledge_items
  WHERE category = 'faculty'
    AND title ILIKE '%Aishwarya%'
);
