# Supabase Database Architecture & Schema Design — CampusGenie

**Database Engine:** Supabase PostgreSQL 15+ with `pgvector` and `pg_trgm` extensions
**Security Model:** Row Level Security (RLS) enabled on **every table**
**Checkpoint:** 1 — Database Relationships & Security Design

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "extends"
    COURSES ||--o{ SEMESTERS : "contains"
    SEMESTERS ||--o{ SUBJECTS : "includes"
    COURSES ||--o{ PROFILES : "enrolled_in"

    PROFILES ||--o{ CONVERSATIONS : "owns"
    CONVERSATIONS ||--o{ MESSAGES : "contains"

    PROFILES ||--o{ STUDY_PLANS : "owns"
    STUDY_PLANS ||--o{ STUDY_TASKS : "contains"
    SUBJECTS ||--o{ STUDY_TASKS : "references"

    DOCUMENTS ||--o{ DOCUMENT_CHUNKS : "split_into"
    INFORMATION_SOURCES ||--o{ KNOWLEDGE_ITEMS : "evidences"
    INFORMATION_SOURCES ||--o{ DOCUMENTS : "catalogs"

    ACADEMIC_YEARS ||--o{ SUBJECTS : "applies_to"
    ACADEMIC_YEARS ||--o{ ACADEMIC_CALENDARS : "defines"
    ACADEMIC_YEARS ||--o{ EXAMINATIONS : "schedules"
    SUBJECTS ||--o{ ACADEMIC_RESOURCES : "provides"
    FACULTY ||--o| PROFILES : "optional_future_link"

    PROFILES ||--o{ ADMIN_ACTIVITY_LOGS : "performs"
    PROFILES ||--o{ AI_USAGE_LOGS : "generates"
```

---

## 2. Shared Data Governance & Verification Enums

Per Section 5 of the specification, **every institutional knowledge, policy, facility, and document record** tracks verification provenance and lifecycle state using native PostgreSQL enums:

```sql
CREATE TYPE app_role AS ENUM ('student', 'admin', 'faculty');

CREATE TYPE verification_status_enum AS ENUM (
  'VERIFIED_OFFICIAL',
  'USER_REPORTED',
  'PENDING_VERIFICATION',
  'CONFLICTING',
  'OUTDATED',
  'ARCHIVED'
);

CREATE TYPE source_type_enum AS ENUM (
  'OFFICIAL_DOCUMENT',
  'OFFICIAL_WEBSITE',
  'UNIVERSITY_SYLLABUS',
  'ADMIN_ENTRY',
  'USER_REPORTED',
  'EXTERNAL_REFERENCE'
);
```

### Mandatory Provenance Columns (Applied to all College Knowledge & Policy Tables)

| Column | Type | Purpose |
| :--- | :--- | :--- |
| `category` | `text NOT NULL` | Domain category (e.g., `attendance`, `dress_code`, `hostel`, `transport`, `fees`) |
| `title` | `text NOT NULL` | Concise record title |
| `content` | `text NOT NULL` | Full detailed content |
| `source_type` | `source_type_enum NOT NULL` | Origin classification |
| `source_reference` | `text NOT NULL` | URL, document title + page, or contributor note |
| `verification_status` | `verification_status_enum NOT NULL DEFAULT 'PENDING_VERIFICATION'` | Authoritative trust badge |
| `date_collected` | `timestamptz NOT NULL DEFAULT now()` | Initial collection date |
| `last_updated_date` | `timestamptz NOT NULL DEFAULT now()` | Auto-updated trigger timestamp |
| `effective_date` | `date` | Optional policy/syllabus start date |
| `expiry_date` | `date` | Optional expiration or academic year end date |
| `verified_by` | `uuid REFERENCES profiles(id)` | Admin who verified or resolved conflicts |
| `verified_at` | `timestamptz` | Timestamp of admin verification |

---

## 3. Complete Table Specifications (34 Relational Tables)

### A. User Management
1. **`profiles`**
   - `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
   - `email text UNIQUE NOT NULL`
   - `full_name text NOT NULL`
   - `role app_role NOT NULL DEFAULT 'student'`
   - `usn text UNIQUE` (University Seat Number, nullable until verified)
   - `course_id uuid REFERENCES courses(id)`
   - `semester_number int CHECK (semester_number BETWEEN 1 AND 6)`
   - `division text CHECK (division IN ('A', 'B', 'C'))` (3 BCA divisions)
   - `phone text`
   - `preferred_study_time text` (`morning`, `afternoon`, `evening`, `night`)
   - `avatar_url text`
   - `is_active boolean NOT NULL DEFAULT true`
   - `created_at timestamptz NOT NULL DEFAULT now()`
   - `updated_at timestamptz NOT NULL DEFAULT now()`

### B. College Information & Academic Hierarchy
2. **`college_profile`**
   - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
   - `college_name text NOT NULL`, `short_name text`, `established_year int`
   - `address text NOT NULL`, `city text`, `state text`, `pincode text`
   - `website_url text NOT NULL`, `university_name text NOT NULL`
   - `principal_name text NOT NULL`, `principal_qualification text`
   - `contact_emails jsonb`, `contact_phones jsonb`
   - `working_hours jsonb`, `office_hours jsonb`
   - Plus standard provenance columns (`source_type`, `source_reference`, `verification_status`, `date_collected`, `last_updated_date`, `effective_date`, `expiry_date`).
3. **`college_information`** — General structured facts (admissions, scholarships, placements summary, student support, canteen status) with full provenance columns.
4. **`departments`** — `id`, `name`, `code`, `description`, `hod_faculty_id uuid`, provenance columns.
5. **`courses`** — `id`, `department_id`, `code` (`BCA`), `name`, `duration_years`, `total_semesters`, `divisions_count`, `eligibility`, `fee_amount numeric`, `fee_period text` (`unknown` / `annual` / `total_course`), `framework` (`SEP`), provenance columns.
6. **`semesters`** — `id`, `course_id`, `semester_number (1..6)`, `title`, `academic_year_id uuid REFERENCES academic_years(id)`.
7. **`subjects`** — `id`, `course_id`, `semester_id`, `academic_year_id`, `subject_code`, `subject_name`, `subject_type` (`theory` | `practical` | `language` | `elective` | `project`), `credits`, `ia_marks`, `exam_marks`, `course_outcomes jsonb`, `units jsonb` (unit-wise syllabus array), `is_active`, provenance columns.
8. **`faculty`** — `id`, `profile_id uuid UNIQUE REFERENCES profiles(id)` *(nullable now; links directly when future Faculty role activates)*, `department_id`, `full_name`, `designation`, `qualification`, `email`, `phone`, `special_roles jsonb` (e.g., `["Coordinator", "Anti-Ragging Committee"]`), `is_teaching boolean`, `is_active boolean`, provenance columns.

### C. Academic Management & AI Study Planner
9. **`academic_years`** — `id`, `label` (e.g., `2024-25`, `2025-26`, `2026-27`), `start_date`, `end_date`, `is_current boolean`, `syllabus_framework` (`SEP`).
10. **`academic_calendars`** — `id`, `academic_year_id`, `semester_id`, `title`, `event_type` (`term_start`, `ia_exam`, `practical_exam`, `semester_exam`, `holiday`, `submission`), `start_date`, `end_date`, `description`, provenance columns.
11. **`examinations`** — `id`, `academic_year_id`, `semester_id`, `subject_id`, `exam_type` (`IA_1`, `IA_2`, `PRACTICAL`, `SEMESTER_END`), `exam_date`, `start_time`, `end_time`, `venue`, `is_published boolean`, provenance columns.
12. **`study_plans`** — `id`, `user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`, `plan_title`, `course_name`, `semester_number`, `target_exam_date`, `duration_days`, `daily_available_hours numeric`, `preferred_study_time`, `subjects jsonb`, `difficult_subjects jsonb`, `ai_raw_metadata jsonb`, `status` (`active` | `completed` | `archived`), `created_at`, `updated_at`.
13. **`study_tasks`** — `id`, `study_plan_id uuid NOT NULL REFERENCES study_plans(id) ON DELETE CASCADE`, `user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`, `subject_id uuid REFERENCES subjects(id)`, `day_number int`, `day_label text`, `task_date date`, `subject_name text`, `start_time text`, `end_time text`, `topic text`, `activity text`, `task_type` (`concept` | `revision` | `mock_exam` | `practice`), `priority` (`High` | `Medium` | `Low`), `completed boolean DEFAULT false`, `completed_at timestamptz`, `notes text`, `sort_order int`.
14. **`academic_resources`** — `id`, `subject_id`, `semester_id`, `academic_year_id`, `resource_type` (`syllabus` | `question_paper` | `notes` | `lab_manual` | `reference`), `title`, `description`, `file_path`, `external_url`, `uploaded_by uuid REFERENCES profiles(id)`, `is_published boolean`, provenance columns.

### D. Policies (Normalized Institutional Policy Tables)
15. **`college_rules`** — General discipline, dress code, ID card rules, grievance/anti-ragging procedures, fines. Includes `rule_group`, `penalty_info`, provenance columns, and `conflicts_with_id uuid REFERENCES college_rules(id)`.
16. **`attendance_policies`** — Subject-wise minimum %, IA & semester eligibility rules, medical certificate rules, condonation fee/authority/discretionary rules (`USER_REPORTED` until verified), provenance columns.
17. **`hostel_policies`** — Eligibility, curfew timings (9 AM–6 PM), overnight leave workflow, warden/parent approvals, visitor rules, required admission documents, provenance columns.
18. **`library_policies`** — Timings, ID requirement, borrowing quota/duration, late fine status, mandatory 1-month-before-exam return rule, digital library rules, provenance columns.
19. **`transport_policies`** — Eligibility, fee status, working days, pass/ID rules, provenance columns.

### E. Knowledge Management & Vector RAG
20. **`information_sources`** — Registry of every document, website page, notice, or human contributor source (`id`, `source_name`, `source_type`, `source_url_or_ref`, `collected_by`, `collection_date`, `notes`).
21. **`knowledge_items`** — Atomic, structured, searchable facts displayed in Knowledge Centre & used alongside RAG (`id`, `source_id`, `category`, `title`, `content`, `tags text[]`, `source_type`, `source_reference`, `verification_status`, `date_collected`, `last_updated_date`, `effective_date`, `expiry_date`, `conflict_note`, `superseded_by uuid REFERENCES knowledge_items(id)`).
22. **`documents`** — Uploaded official/reference PDF, DOCX, TXT files (`id`, `source_id`, `file_name`, `storage_path`, `mime_type`, `file_size_bytes`, `category`, `academic_year_id`, `chunk_size`, `chunk_overlap`, `total_chunks`, `processing_status` (`pending` | `processing` | `indexed` | `failed`), `error_message`, `uploaded_by`, `is_active boolean`, provenance columns).
23. **`document_chunks`**
    - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
    - `document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE`
    - `chunk_index int NOT NULL`
    - `document_name text NOT NULL`
    - `category text NOT NULL`
    - `page_number int`
    - `section_title text`
    - `chunk_content text NOT NULL`
    - `token_count int`
    - `embedding vector(768) NOT NULL`
    - `fts tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce(section_title, '') || ' ' || chunk_content)) STORED`
    - `verification_status verification_status_enum NOT NULL`
    - `effective_date date`
    - `expiry_date date`
    - `upload_date timestamptz NOT NULL DEFAULT now()`

### F. Chat Management
24. **`conversations`** — `id`, `user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`, `title`, `last_message_at`, `is_archived`, `created_at`, `updated_at`.
25. **`messages`** — `id`, `conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE`, `user_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`, `role` (`user` | `assistant` | `system`), `content text NOT NULL`, `citations jsonb DEFAULT '[]'`, `tool_calls jsonb DEFAULT '[]'`, `suggested_prompts jsonb DEFAULT '[]'`, `model_name text`, `token_usage jsonb`, `created_at`.

### G. Events & Announcements
26. **`events`** — `id`, `title`, `slug`, `category` (`technical` | `coding` | `hackathon` | `workshop` | `seminar` | `sports` | `nss` | `academic` | `other`), `description`, `venue`, `start_date timestamptz`, `end_date timestamptz`, `registration_deadline timestamptz`, `registration_url`, `organizer`, `eligibility`, `is_published boolean DEFAULT false`, `created_by`, provenance columns.
27. **`announcements`** — `id`, `title`, `content`, `category` (`general` | `academic` | `exam` | `holiday` | `placement` | `scholarship` | `urgent`), `priority` (`normal` | `important` | `urgent`), `attachment_url`, `is_published boolean DEFAULT false`, `published_at timestamptz`, `created_by`, provenance columns.

### H. Facilities
28. **`facilities`** — Campus facilities (Computer Labs, Library, Drinking Water, Washrooms, First-Aid, CCTV, Security, Smart Boards, Wi-Fi `[CONFLICTING]`, Canteen `[Unavailable]`, Parking) with `facility_type`, `availability_status`, `timings`, `location`, `rules`, provenance columns.
29. **`hostel_information`** — Girls' hostel capacity, fee, included amenities, meal schedule, warden fields, admission documents, provenance columns.
30. **`transport_routes`** — Bus route name, area covered, morning pickup time, afternoon drop time, pickup points jsonb, fee info, contact, operating days, provenance columns.
31. **`sports_facilities`** — Indoor/outdoor sport name, type (`indoor` | `outdoor`), venue, equipment provided, coaching availability, competition levels, provenance columns.

### I. Administration & Analytics
32. **`admin_activity_logs`** — `id`, `admin_id uuid NOT NULL REFERENCES profiles(id)`, `action` (`CREATE` | `UPDATE` | `DELETE` | `VERIFY` | `ARCHIVE` | `UPLOAD`), `entity_type`, `entity_id`, `summary`, `before_state jsonb`, `after_state jsonb`, `created_at`.
33. **`system_settings`** — Key-value configuration (`rag_chunk_size`, `rag_chunk_overlap`, `rag_similarity_threshold`, `rag_top_k`, `default_ai_model`, `fallback_message`) editable by admins.
34. **`ai_usage_logs`** — `id`, `user_id`, `feature` (`chat` | `rag_search` | `study_planner` | `function_calling` | `embedding`), `model_name`, `input_tokens`, `output_tokens`, `latency_ms`, `status`, `error_code`, `created_at`.

---

## 4. Indexing & Hybrid Vector Search Function

```sql
CREATE EXTENSION IF NOT EXISTS vector SCHEMA extensions;

-- Vector & FTS indexes for fast RAG retrieval
CREATE INDEX idx_chunks_embedding_hnsw
  ON document_chunks USING hnsw (embedding vector_cosine_ops);

CREATE INDEX idx_chunks_fts_gin
  ON document_chunks USING gin (fts);

CREATE INDEX idx_chunks_doc_status
  ON document_chunks (document_id, verification_status);

CREATE INDEX idx_messages_conversation_created
  ON messages (conversation_id, created_at ASC);

CREATE INDEX idx_events_published_start
  ON events (is_published, start_date);

CREATE INDEX idx_study_tasks_plan_day
  ON study_tasks (study_plan_id, day_number, sort_order);
```

### RLS-Aware Hybrid Search RPC (`SECURITY INVOKER`)

```sql
CREATE OR REPLACE FUNCTION public.hybrid_search_chunks(
  query_text text,
  query_embedding vector(768),
  match_count int DEFAULT 6,
  include_unverified boolean DEFAULT true,
  full_text_weight float DEFAULT 1.0,
  semantic_weight float DEFAULT 1.4,
  rrf_k int DEFAULT 50
)
RETURNS TABLE (
  id uuid,
  document_id uuid,
  document_name text,
  category text,
  page_number int,
  section_title text,
  chunk_content text,
  verification_status verification_status_enum,
  effective_date date,
  similarity_score float,
  combined_score float
)
LANGUAGE sql
SECURITY INVOKER
AS $$
  WITH eligible AS (
    SELECT dc.*
    FROM document_chunks dc
    JOIN documents d ON d.id = dc.document_id
    WHERE d.is_active = true
      AND d.processing_status = 'indexed'
      AND dc.verification_status NOT IN ('OUTDATED', 'ARCHIVED')
      AND (dc.expiry_date IS NULL OR dc.expiry_date >= CURRENT_DATE)
      AND (include_unverified OR dc.verification_status = 'VERIFIED_OFFICIAL')
  ),
  full_text AS (
    SELECT id,
           row_number() OVER (ORDER BY ts_rank_cd(fts, websearch_to_tsquery('english', query_text)) DESC) AS rank_ix
    FROM eligible
    WHERE fts @@ websearch_to_tsquery('english', query_text)
    LIMIT 30
  ),
  semantic AS (
    SELECT id,
           1 - (embedding <=> query_embedding) AS sim,
           row_number() OVER (ORDER BY embedding <=> query_embedding ASC) AS rank_ix
    FROM eligible
    ORDER BY embedding <=> query_embedding ASC
    LIMIT 30
  )
  SELECT
    e.id,
    e.document_id,
    e.document_name,
    e.category,
    e.page_number,
    e.section_title,
    e.chunk_content,
    e.verification_status,
    e.effective_date,
    coalesce(s.sim, 0.0)::float AS similarity_score,
    (
      coalesce(1.0 / (rrf_k + ft.rank_ix), 0.0) * full_text_weight +
      coalesce(1.0 / (rrf_k + s.rank_ix), 0.0) * semantic_weight +
      CASE WHEN e.verification_status = 'VERIFIED_OFFICIAL' THEN 0.015 ELSE 0.0 END
    )::float AS combined_score
  FROM full_text ft
  FULL OUTER JOIN semantic s ON ft.id = s.id
  JOIN eligible e ON coalesce(ft.id, s.id) = e.id
  ORDER BY combined_score DESC
  LIMIT least(match_count, 20);
$$;
```

---

## 5. Row Level Security (RLS) Policy Matrix

Helper function `public.is_admin()` (declared `SECURITY DEFINER`, `SET search_path = public`) checks `EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin' AND is_active = true)` cleanly without recursive RLS loops.

| Table Group | Student (`auth.uid()`) | Admin (`public.is_admin()`) | Anonymous / Public |
| :--- | :--- | :--- | :--- |
| `profiles` | `SELECT` & `UPDATE` own profile (`role` column immutable via trigger/check) | Full `SELECT`, `UPDATE` (role & active status) | No access |
| `conversations`, `messages` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` where `user_id = auth.uid()` | No access to student private chats (privacy preserved) | No access |
| `study_plans`, `study_tasks` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` where `user_id = auth.uid()` | No access to student private study plans | No access |
| `college_profile`, `departments`, `courses`, `semesters`, `subjects`, `faculty`, `facilities`, `hostel_information`, `transport_routes`, `sports_facilities`, `college_rules`, `attendance_policies`, `hostel_policies`, `library_policies`, `transport_policies`, `knowledge_items` | `SELECT` active non-archived records | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `SELECT` minimal public college overview only |
| `events`, `announcements`, `academic_resources`, `academic_calendars`, `examinations` | `SELECT` where `is_published = true` | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` | `SELECT` published public events only |
| `documents`, `document_chunks`, `information_sources` | `SELECT` active non-archived documents & chunks | Full `SELECT`, `INSERT`, `UPDATE`, `DELETE` | No access |
| `admin_activity_logs`, `system_settings`, `ai_usage_logs` | No access (only backend service logs AI usage) | `SELECT` (and `UPDATE` `system_settings`); `admin_activity_logs` append-only | No access |
| Supabase Storage (`college-documents` bucket) | Read/download signed URLs for active published docs via backend | Upload, replace, delete | No access |

---

## 6. Verification Status State Machine

```mermaid
stateDiagram-v2
    [*] --> USER_REPORTED: Student or initial unverified input
    [*] --> PENDING_VERIFICATION: Website or unconfirmed source
    [*] --> VERIFIED_OFFICIAL: Official uploaded PDF or Admin entry

    USER_REPORTED --> PENDING_VERIFICATION: Flagged for review
    PENDING_VERIFICATION --> VERIFIED_OFFICIAL: Admin confirms with source
    PENDING_VERIFICATION --> CONFLICTING: Contradicts official website or handbook
    CONFLICTING --> VERIFIED_OFFICIAL: Admin resolves discrepancy
    VERIFIED_OFFICIAL --> OUTDATED: Superseded by newer notice or academic year
    USER_REPORTED --> OUTDATED: Proven invalid or expired
    OUTDATED --> ARCHIVED: Retained for historical audit only
```
