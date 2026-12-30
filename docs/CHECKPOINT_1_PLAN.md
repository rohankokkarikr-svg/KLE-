# CHECKPOINT 1 — PROJECT PLAN & ARCHITECTURE BLUEPRINT
## CampusGenie: AI-Powered Campus Assistant for KLE Society's College of BCA, Gokak

---

## 1. Comprehensive Project Requirements Analysis

CampusGenie solves information fragmentation for students at **KLE Society's College of BCA, Gokak** (Near Byalikata, Gokak, Karnataka; affiliated with **Rani Channamma University, Belagavi**). Rather than acting as a generic LLM wrapper, CampusGenie enforces a **strict institutional truthfulness architecture**:

- **Primary Authority Hierarchy:** Official college documents (`VERIFIED_OFFICIAL`) > Verified official website records > Clearly labeled `USER_REPORTED` information > Explicit disclosure of `CONFLICTING` records > Transparent fallback when verified data is missing.
- **Zero Client-Side Secret Exposure:** Google Gemini API keys and Supabase service-role credentials reside strictly in the Node.js/Express backend.
- **Strict Tenant & Role Isolation:** Student conversations, messages, study plans, and study tasks are strictly isolated per `auth.uid()` via PostgreSQL RLS and Express middleware. Only verified admins may upload official documents, verify facts, or publish events/notices.
- **Future Role Readiness:** Database schema (`app_role = 'student' | 'admin' | 'faculty'`) and `faculty.profile_id` relationship allow activating faculty accounts later without schema redesign.

### Eight Core Modules Mapped

| Module | Primary Purpose | Backend Engine |
| :--- | :--- | :--- |
| 1. AI Campus Chatbot | Streaming SSE Q&A, history, copy, regenerate, follow-ups | Express SSE + `@google/genai` (`gemini-2.5-flash`) |
| 2. College Knowledge Assistant (RAG) | PDF/DOCX/TXT ingestion, chunking, embeddings, hybrid search, citations | `pdf-parse`/`mammoth` + Gemini Embeddings + `pgvector` RRF |
| 3. AI Study Planner | Structured JSON schedules, weekly timetable, completable tasks | Gemini `responseSchema` + Zod + `study_plans`/`study_tasks` |
| 4. Campus Events Assistant | Live event lookup, search, categories, academic calendar, notices | Gemini Function Calling (7 DB tools) + `events`/`announcements` |
| 5. Student Dashboard | Unified daily study tasks, progress, upcoming events, quick campus facts | Aggregated Student API endpoints |
| 6. College Admin Dashboard | Verification queue, document management, CRUD across all college tables, analytics, audit logs | Admin RBAC APIs + `admin_activity_logs` |
| 7. Academic Resource Centre | Semester-wise RCUB SEP BCA syllabus (Sem 1–6), question papers, faculty notes | `courses`, `semesters`, `subjects`, `academic_resources` |
| 8. Student Info & Facilities | Dress code, attendance/condonation, hours, library, lab, hostel, transport, parking, sports, support | Structured Policy & Facility tables with verification badges |

---

## 2. Missing, Unverified & Conflicting Information Register

Per Section 5 & Section 23, before building the knowledge base we audited the supplied specifications alongside the official college website ([https://klebcagokak.com/](https://klebcagokak.com/)) and RCUB syllabus portal ([https://rcub.ac.in/](https://rcub.ac.in/)). **No missing fact will ever be guessed or fabricated.**

### A. Discrepancies & Conflicts Detected (Require Admin Resolution)

| # | Topic | Supplied / User Info | Official Website / Document Finding | Required System Handling |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Principal Name Spelling** | User info states **Prashant Kimati** | `klebcagokak.com` lists **Prof. Prashant M. Kivati** (Principal, B.E., M.Tech CSE) | Store as `CONFLICTING` / `PENDING_VERIFICATION` pointing to official site spelling; ask Admin/Mentor to confirm |
| 2 | **Campus Wi-Fi** | User reports free campus-wide Wi-Fi is **unavailable** | `klebcagokak.com` advertises 24x7 internet & free Wi-Fi in and around computer labs/campus | Explicitly store as `CONFLICTING`; CampusGenie presents both claims without taking a side until Admin verifies |
| 3 | **Grievance & Anti-Ragging Committees** | User reports **no dedicated grievance or anti-ragging committee** | `klebcagokak.com` lists an active **Grievance Portal** AND an **Anti-Ragging Committee & Squad** (with named members), and Code of Conduct includes grievance/disciplinary procedures | Store as `CONFLICTING`; **safety rule:** always direct students to the Principal, official Grievance Portal, and Anti-Ragging Committee—never discourage reporting |
| 4 | **Dress Code Code of Conduct vs Notice** | Code of Conduct: blazer+shoes Mon–Tue, formal Wed–Thu, casual Fri–Sat, ID during classes/practicals | Separate student notice (issue date unknown): uniform mandatory Mon–Tue, formal shoes compulsory, ID at all times, fines/disciplinary action | Store **both** sources separately with notice `effective_date = NULL` (`PENDING_VERIFICATION`); Admin verification resolves precedence |
| 5 | **Library Borrowing vs Exam Return Rule** | User reports unlimited books, 6-month duration, no late fine (`USER_REPORTED`) | Code of Conduct mandates UG students **return all library books 1 month before final exams** | Always mention the mandatory 1-month pre-exam return rule alongside `USER_REPORTED` borrowing terms |
| 6 | **Faculty Count** | User reports **>25 faculty members** | `klebcagokak.com` currently lists ~12 teaching/lab staff + 6 non-teaching staff | Flag faculty roster as `PENDING_VERIFICATION` until Admin imports full official staff directory |
| 7 | **Additional Courses** | User notes "other courses are reported to be offered" | `klebcagokak.com` highlights **BCA** (est. 2018); KLE Degree College Gokak handles other streams separately | Do not list unverified courses; keep `PENDING_VERIFICATION` until confirmed |

### B. Missing Information & Source Files Required Before Checkpoint 3

1. **BCA Fee Period (`₹25,000`):** Unknown whether annual or complete 3-year course fee; exact admission document checklist, additional exam/university fees, and SSP scholarship workflow links.
2. **Girls' Hostel Gaps:** Hostel warden's name and phone number, exact breakfast/lunch/dinner timings, official fee receipt confirmation (currently `₹5,000/year` is `USER_REPORTED`).
3. **Transportation Gaps:** Bus route numbers, driver/coordinator contact details, exact stop pickup/drop timings beyond Gokak Bus Stand, Market Area, and Govt Hospital.
4. **Faculty Contacts & Roles:** Official emails/phones, exact BCA HOD name (Website notes Prof. Malikjan N. Bagawan as Coordinator), student mentors, and Placement Coordinator contact.
5. **Placements & Events:** Recruiting companies beyond Wipro, annual placement stats/roles/eligibility, student club names, NSS officer, and confirmed upcoming event dates (`Inception`, `Sayonara`, workshops, hackathons).
6. **Raw Source Files for RAG Ingestion:**
   - Students' Code of Conduct PDF/DOCX (KLE BBA & BCA Institutions, RCU Belagavi Cluster)
   - Dress code notice image/PDF/text
   - RCUB SEP BCA Syllabus PDF (`https://rcub.ac.in/uploads/pdf/Syllabus/UG_SEP_Syllabus_1_to_6/BCA.pdf`)
   - Current academic calendar & IA exam timetable (when available)
7. **Deployment Credentials (Needed for Checkpoint 2):**
   - `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and Supabase database connection/project ref.

---

## 3. Detailed User Stories & Acceptance Criteria

### Epic 1: Authentication & Role-Based Access
- **US-1.1 (Student Registration & Login):** As a BCA student, I can register with my name, email, semester (1–6), and division (A/B/C), log in securely, and reset a forgotten password so my chats and study plans stay private.
  - *AC:* Account always defaults to `role = 'student'`; JWT verified server-side; invalid credentials show clear error messages.
- **US-1.2 (Data Isolation):** As a student, I can never view another student's conversations, study plans, or admin endpoints.
  - *AC:* Cross-user requests return `403/404` and PostgreSQL RLS blocks direct table access.

### Epic 2: AI Campus Chatbot (Checkpoint 2)
- **US-2.1 (Streaming Conversation):** As a student, I can ask questions in simple English and watch CampusGenie stream structured markdown answers in real time via SSE.
  - *AC:* First token streams smoothly; supports markdown headings, bullet points, tables, and code blocks.
- **US-2.2 (Conversation Controls):** As a student, I can start a new chat, browse previous conversations, rename or delete chats, copy answers, regenerate the last reply, and click suggested follow-up prompts.
  - *AC:* All messages persist in Supabase `conversations` and `messages`; follow-up turns preserve prior conversation context.

### Epic 3: College Knowledge Assistant / RAG (Checkpoint 3)
- **US-3.1 (Document Upload & Indexing):** As an administrator, I can upload official PDF, DOCX, or TXT documents with category, verification status, and effective dates so CampusGenie answers from authentic institutional records.
  - *AC:* File stored in private Supabase Storage; text extracted with page/section tracking; chunked and embedded into `document_chunks`.
- **US-3.2 (Cited & Trust-Aware Answers):** As a student, I receive source citations (document name, section, page number) and clear warnings when information is `USER_REPORTED`, `CONFLICTING`, or unavailable.
  - *AC:* No fabricated page numbers; `OUTDATED`/`ARCHIVED` docs excluded by default; missing data triggers the exact college office fallback response.

### Epic 4: AI Study Planner (Checkpoint 4)
- **US-4.1 (Personalized Timetable Generation):** As a student, I can enter my semester, subjects, exam date, daily study hours, difficult subjects, and preferred study time to generate a personalized study plan.
  - *AC:* Gemini returns structured JSON validated against Zod before saving `study_plans` and `study_tasks`.
- **US-4.2 (Interactive Weekly Timetable & Progress):** As a student, I can view my plan as a weekly timetable, check off completed tasks, edit/add revision or mock exam tasks, regenerate, or delete plans.
  - *AC:* Completion percentage updates live and persists across reloads.

### Epic 5: Live Campus Events & Gemini Function Calling (Checkpoint 5)
- **US-5.1 (Live Conversational Queries):** As a student, when I ask "What events are happening this week?" or "When is IA exam?", CampusGenie invokes backend database functions to fetch live published Supabase data.
  - *AC:* All 7 declared tools execute real SQL queries; empty query results never cause Gemini to invent fake events.
- **US-5.2 (Event Discovery & Admin Publishing):** As an admin, I can create, edit, publish, or delete events and announcements; as a student, I can filter and browse them on the Events page.
  - *AC:* Students receive `403` on admin write endpoints.

### Epic 6: Student Dashboard, Syllabus & Facilities
- **US-6.1 (Student Hub):** As a student, I see today's study tasks, overall study progress, upcoming events, announcements, quick college rules, and a chat shortcut right on login.
- **US-6.2 (Academic Resource Centre):** As a student, I can inspect RCUB SEP BCA subjects semester-wise (codes, units, course outcomes, practicals, academic year) and access question papers/notes.
- **US-6.3 (Campus Facilities & Policies):** As a student, I can view clearly labeled working hours, dress code, attendance rules, library, labs, girls' hostel, Gokak bus timings, parking, sports, and student support links.

### Epic 7: Admin Verification, Governance & Analytics
- **US-7.1 (Verification Queue & Conflict Resolution):** As an admin, I can review `USER_REPORTED`, `PENDING_VERIFICATION`, and `CONFLICTING` records, resolve discrepancies, mark old notices `OUTDATED`, and promote verified records to `VERIFIED_OFFICIAL`.
- **US-7.2 (Analytics & Audit Logs):** As an admin, I can view student counts, AI usage metrics, RAG coverage, and an immutable audit log of every administrative action.

---

## 4. Complete Application Screen Structure (29 Screens + Future Faculty Stub)

### A. Public Pages (5 Screens)
| # | Screen | Route | Key Components & Purpose |
| :--- | :--- | :--- | :--- |
| 1 | **Landing Page** | `/` | Hero ("Your Smart AI Companion for Campus Life"), KLE BCA Gokak overview, 4 AI capability highlights, public upcoming events preview, CTA to Login/Register |
| 2 | **About CampusGenie** | `/about` | Mission, verification badge explainer (`VERIFIED_OFFICIAL` vs `USER_REPORTED` vs `CONFLICTING`), RCUB SEP alignment, privacy/security guarantees |
| 3 | **Login** | `/login` | Email/password sign-in, validation errors, role-aware redirect (`/student/dashboard` or `/admin/dashboard`) |
| 4 | **Registration** | `/register` | Student signup (`full_name`, `email`, `password`, `semester_number`, `division`, optional `usn`) |
| 5 | **Forgot Password** | `/forgot-password` | Email recovery request via Supabase Auth |

### B. Student Dashboard Area (11 Screens — Shared `StudentLayout` with Responsive Sidebar)
| # | Screen | Route | Key Features |
| :--- | :--- | :--- | :--- |
| 1 | **Student Dashboard** | `/student/dashboard` | Personalized welcome, today's study tasks checklist, study progress ring, upcoming events, announcements, quick college info cards, AI chat prompt launcher |
| 2 | **AI Chat** | `/student/chat` & `/student/chat/:id` | ChatGPT-style split layout: conversation sidebar, New Chat, SSE streaming markdown output, live tool badges, collapsible source citations, copy, regenerate, suggested prompts |
| 3 | **Chat History** | `/student/history` | Searchable archive of all past conversations with rename, resume, and delete actions |
| 4 | **Knowledge Centre** | `/student/knowledge` | Hybrid search over college policies & documents with verification status filter chips (`VERIFIED_OFFICIAL`, `USER_REPORTED`, `CONFLICTING`) |
| 5 | **Academic Resources** | `/student/resources` | Semester 1–6 RCUB SEP syllabus explorer (subject codes, units, course outcomes, academic year selector) + downloadable question papers & faculty materials |
| 6 | **AI Study Planner** | `/student/study-planner` | Wizard form for course, semester, subjects, exam date, daily hours, difficult subjects, study time -> generates & lists saved study plans |
| 7 | **Weekly Timetable** | `/student/timetable` & `/student/study-planner/:id` | Day-by-day visual timetable grid, task completion checkboxes, inline task editor, add revision/mock test, progress bar, regenerate/delete |
| 8 | **Campus Events** | `/student/events` | Search & category filters (`Technical`, `Coding`, `Hackathon`, `Workshop`, `Sports`, `NSS`), detail modal, registration deadline & link |
| 9 | **College Facilities** | `/student/facilities` | Categorized directory: Timings, Library, Computer Labs, Girls' Hostel, Gokak Bus Transport, Parking, Sports, Canteen/Wi-Fi status notices, Student Support |
| 10 | **Student Profile** | `/student/profile` | View/edit name, USN, semester, division, phone, preferred study time |
| 11 | **Settings** | `/student/settings` | Password change, preferred AI study defaults, knowledge filter preference (e.g., highlight unverified warnings), session logout |

### C. College Admin Dashboard Area (13 Screens — Shared `AdminLayout` with Audit Banner)
| # | Screen | Route | Key Features |
| :--- | :--- | :--- | :--- |
| 1 | **Admin Overview** | `/admin/dashboard` | KPI cards (students, indexed docs, pending verifications, active events, AI requests), recent activity logs, quick action shortcuts |
| 2 | **Student Management** | `/admin/students` | Search/filter students by semester & division, inspect status, activate/deactivate accounts |
| 3 | **College Information Management** | `/admin/college-info` | Manage college profile (Principal, contacts, working/office hours), admissions, fees, scholarships, placements, canteen & Wi-Fi |
| 4 | **Document Management** | `/admin/documents` | Drag-and-drop PDF/DOCX/TXT upload, chunk preview, processing status, mark `OUTDATED`/`ARCHIVED`, re-index, delete |
| 5 | **Knowledge Base Management** | `/admin/knowledge-base` | CRUD on structured `knowledge_items` & rules (dress code, attendance, library) with source provenance fields |
| 6 | **Syllabus Management** | `/admin/syllabus` | Manage academic years, semesters 1–6, subject codes, units, course outcomes, practicals without mixing syllabus versions |
| 7 | **Faculty Management** | `/admin/faculty` | Add/edit teaching & non-teaching staff, HOD/coordinator/anti-ragging committee roles, verification status |
| 8 | **Events Management** | `/admin/events` | Create/edit/publish/unpublish/delete campus events, venues, registration links & deadlines |
| 9 | **Announcements Management** | `/admin/announcements` | Publish & manage official notices with priority badges and expiry dates |
| 10 | **Hostel Management** | `/admin/hostel` | Manage girls' hostel fee, capacity, amenities, meal timings, warden contact, leave policy, verification badge |
| 11 | **Transportation Management** | `/admin/transport` | Manage bus routes, Gokak pickup points, timings, fee status, driver/office contact |
| 12 | **Verification Management** | `/admin/verification` | Dedicated triage queue for `USER_REPORTED`, `PENDING_VERIFICATION`, and `CONFLICTING` items with side-by-side resolution workflow |
| 13 | **AI Usage Analytics** | `/admin/analytics` | Query volume, streaming latency, token usage, RAG match rate, top topics, recent tool calls, and `admin_activity_logs` viewer |

---

## 5. Development Roadmap & Green-Flag Checkpoints

| Checkpoint | Phases Included | Deliverables | Verification & Gate Criteria |
| :--- | :--- | :--- | :--- |
| **Checkpoint 1 — Plan** *(Current)* | Phase 1: Project Setup & Architecture | Complete specs, missing-info audit, user stories, 29 screens, 34-table DB/RLS blueprint, API & tool contracts | **Mentor Review & Approval** before writing Checkpoint 2 code |
| **Checkpoint 2 — Chat** | Phases 2–6: Repo scaffold, Supabase schema + Auth + RLS, Student/Admin layout shell, `@google/genai` chat + SSE streaming + history | Working authenticated Student & Admin logins, full streaming chatbot, persisted conversations & messages, rename/delete/copy/regenerate | Auth & RLS isolation tests pass; SSE stream renders cleanly; history persists in Supabase |
| **Checkpoint 3 — Knowledge (RAG)** | Phase 7: Document upload, Supabase Storage, PDF/DOCX/TXT extraction, chunking, Gemini embeddings, hybrid `pgvector` search, citations | Admin upload pipeline + Knowledge Centre + RAG-grounded chatbot answers with page/section citations & verification status rules | Upload & chunk tests pass; citations match exact doc/page; `OUTDATED` excluded; missing info triggers exact fallback |
| **Checkpoint 4 — Smart Feature** | Phase 8: AI Study Planner & Weekly Timetable | Structured JSON planner (`responseSchema` + Zod), interactive weekly timetable, completable/editable tasks, Student Dashboard integration | Zod validation test passes; timetable renders & persists; progress updates accurately |
| **Checkpoint 5 — Action & Production Polish** | Phases 9–12: Gemini Function Calling (7 live DB tools), full Admin Dashboard CRUD (Events, Notices, Syllabus, Faculty, Hostel, Transport, Verification Queue, Analytics), E2E security & performance tests, Deployment docs | Full production-ready 8-module application with real database tool calls, conflict resolution, audit logs, and automated test suite | All 7 Gemini tools return live Supabase records; students blocked from admin routes; full security/RLS/API test suite passes |
