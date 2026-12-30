# REST & SSE API Specification — CampusGenie

**Base URL (Dev):** `http://localhost:5000/api`
**Authentication:** `Authorization: Bearer <supabase_access_jwt>` (unless marked Public)
**Validation:** Strict `zod` schemas on `req.params`, `req.query`, and `req.body`
**Checkpoint:** 1 — API Contracts & Gemini Function Declarations

---

## 1. Standard Response & Error Format

### Success Response
```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "2026-12-28T15:00:00.000Z"
  }
}
```

### Error Response
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid semester number; must be between 1 and 6.",
    "details": []
  }
}
```

| HTTP Code | Error Code | Usage |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Failed Zod input validation |
| `401` | `UNAUTHORIZED` | Missing, expired, or invalid Supabase JWT |
| `403` | `FORBIDDEN` | Authenticated user lacks required `admin` role or owns another resource |
| `404` | `NOT_FOUND` | Requested record or conversation does not exist |
| `413` | `PAYLOAD_TOO_LARGE` | Uploaded file exceeds 20 MB limit |
| `429` | `RATE_LIMIT_EXCEEDED` | Auth / AI / API rate limit reached |
| `502` | `AI_UPSTREAM_ERROR` | Gemini generation or structured validation failed safely |

---

## 2. Authentication Endpoints (`/api/auth`)

Rate Limit: `10 requests / 15 min` per IP on auth mutations.

| Method | Endpoint | Access | Request Body / Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ email, password, full_name, semester_number, division, usn? }` -> Creates Supabase Auth user + `profiles` row (`role` forced to `'student'`) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` -> Returns `{ session, user, profile }` |
| `POST` | `/api/auth/logout` | Auth | Revokes current session token |
| `POST` | `/api/auth/forgot-password` | Public | `{ email }` -> Triggers Supabase recovery email |
| `GET` | `/api/auth/me` | Auth | Returns current authenticated user + `profiles` row |
| `PUT` | `/api/auth/profile` | Auth | Updates own `full_name`, `semester_number`, `division`, `phone`, `preferred_study_time` (blocks `role` change) |

---

## 3. AI Chat & Streaming Endpoints (`/api/chat`)

Rate Limit: `30 requests / 15 min` per user.

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/chat/stream` | Student/Admin | Streams CampusGenie AI response over **Server-Sent Events (`text/event-stream`)**, runs RAG + Gemini Function Calling, persists messages in Supabase |
| `GET` | `/api/chat/conversations` | Student/Admin | Lists only the caller's conversations sorted by `last_message_at DESC` |
| `POST` | `/api/chat/conversations` | Student/Admin | Creates an empty conversation (`{ title? }`) |
| `GET` | `/api/chat/conversations/:id` | Owner | Fetches conversation metadata + ordered messages with citations & tool badges |
| `PATCH` | `/api/chat/conversations/:id` | Owner | Renames conversation (`{ title }`) or toggles archive |
| `DELETE` | `/api/chat/conversations/:id` | Owner | Deletes conversation and cascades messages |
| `POST` | `/api/chat/conversations/:id/regenerate` | Owner | Regenerates the last assistant response for the latest user turn via SSE |

### `POST /api/chat/stream` Request & SSE Event Protocol

**Request Body:**
```json
{
  "conversationId": "optional-uuid-or-null",
  "message": "What is the minimum attendance required and are there events this week?",
  "includeUnverified": true
}
```

**SSE Events Emitted:**
- `event: session` -> `{"conversationId": "uuid", "userMessageId": "uuid", "title": "Attendance & Upcoming Events"}`
- `event: status` -> `{"stage": "retrieving_knowledge" | "calling_tool" | "generating", "detail": "Searching official documents..."}`
- `event: tool_call` -> `{"name": "get_upcoming_events", "args": {"days_ahead": 7}, "resultCount": 2}`
- `event: token` -> `{"text": "According to the Students' Code of Conduct..."}`
- `event: citations` -> `{"citations": [{"document_name": "Students' Code of Conduct", "section_title": "Dress Code & Attendance", "page_number": 9, "verification_status": "VERIFIED_OFFICIAL"}]}`
- `event: followups` -> `{"prompts": ["What are the attendance condonation rules?", "Show upcoming coding events"]}`
- `event: done` -> `{"assistantMessageId": "uuid", "model": "gemini-2.5-flash"}`
- `event: error` -> `{"code": "AI_UPSTREAM_ERROR", "message": "..."}`

---

## 4. Documents & Knowledge Base Endpoints (`/api/documents`, `/api/knowledge`)

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/documents/upload` | Admin | `multipart/form-data` (`file`: `.pdf`/`.docx`/`.txt`, `title`, `category`, `source_type`, `source_reference`, `verification_status`, `effective_date?`, `expiry_date?`, `academic_year_id?`). Stores file in Supabase Storage, extracts pages/sections, chunks, generates 768-dim Gemini embeddings, inserts `document_chunks`, logs audit entry |
| `GET` | `/api/documents` | Auth | Lists active documents (Admin also sees `OUTDATED`/`ARCHIVED`/failed status) |
| `GET` | `/api/documents/:id` | Auth | Document metadata + signed download URL + chunk count |
| `PATCH` | `/api/documents/:id` | Admin | Updates `verification_status`, `effective_date`, `expiry_date`, `is_active` (or triggers re-index) |
| `DELETE` | `/api/documents/:id` | Admin | Deletes from Storage + `documents` + `document_chunks` + logs audit |
| `POST` | `/api/knowledge/search` | Auth | Runs hybrid search (`hybrid_search_chunks` + `knowledge_items`) and returns ranked chunks with verification badges & citations |
| `GET` | `/api/knowledge/items` | Auth | Paginated Knowledge Centre items filtered by `category`, `verification_status`, search query |
| `POST` | `/api/knowledge/items` | Admin | Creates structured knowledge record with full provenance |
| `PUT` | `/api/knowledge/items/:id` | Admin | Updates / resolves conflicting or user-reported knowledge item |

---

## 5. AI Study Planner Endpoints (`/api/study-planner`)

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/study-planner/generate` | Student/Admin | Input: `{ course, semester, subjects[], exam_date, daily_available_hours, difficult_subjects[], preferred_study_time, duration_days }`. Calls Gemini structured JSON -> validates with Zod -> persists `study_plans` & `study_tasks` |
| `GET` | `/api/study-planner` | Owner | Lists all study plans for the authenticated student with task completion stats |
| `GET` | `/api/study-planner/:id` | Owner | Full weekly timetable + ordered `study_tasks` |
| `PUT` | `/api/study-planner/:id` | Owner | Updates plan title/status or regenerates schedule |
| `DELETE` | `/api/study-planner/:id` | Owner | Deletes plan and cascades `study_tasks` |
| `PATCH` | `/api/study-tasks/:taskId` | Owner | Toggles `completed`, edits `topic`, `start_time`, `end_time`, `priority`, `notes` |
| `POST` | `/api/study-planner/:id/tasks` | Owner | Adds a custom revision or mock test task to a plan |

### Study Planner Strict Output Schema (Gemini `responseSchema` + Zod)

```json
{
  "plan_title": "BCA Semester 3 Study Plan",
  "duration_days": 7,
  "subjects": ["Python Programming", "Operating Systems", "Data Structures"],
  "schedule": [
    {
      "day": "Monday",
      "day_number": 1,
      "tasks": [
        {
          "subject": "Data Structures",
          "start_time": "18:00",
          "end_time": "19:30",
          "topic": "Linked Lists & Complexity Analysis",
          "activity": "Learn concepts and dry-run pointer traversal",
          "task_type": "concept",
          "priority": "High",
          "completed": false
        }
      ]
    }
  ]
}
```

---

## 6. Campus Events & Announcements (`/api/events`, `/api/announcements`, `/api/admin/*`)

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/events` | Public/Auth | Lists published events with filters (`category`, `search`, `from`, `to`) |
| `GET` | `/api/events/upcoming` | Public/Auth | Returns upcoming published events ordered by `start_date ASC` |
| `GET` | `/api/events/:id` | Public/Auth | Full event details including venue, deadline, registration link |
| `GET` | `/api/announcements` | Public/Auth | Published college announcements filtered by `category` / `priority` |
| `POST` | `/api/admin/events` | Admin | Create/publish official event |
| `PUT` | `/api/admin/events/:id` | Admin | Update event details, dates, venue, or publication status |
| `DELETE` | `/api/admin/events/:id` | Admin | Delete event + audit log |
| `POST` | `/api/admin/announcements` | Admin | Create/publish announcement |
| `PUT` | `/api/admin/announcements/:id` | Admin | Update announcement |
| `DELETE` | `/api/admin/announcements/:id` | Admin | Delete announcement |

---

## 7. College Information, Syllabus & Admin Management

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/college` | Public/Auth | College profile, working hours, office hours, verification badges |
| `GET` | `/api/college/facilities` | Auth | Facilities, hostel info, transport routes, sports, Wi-Fi/canteen statuses |
| `GET` | `/api/college/rules` | Auth | Dress code (both handbook & notice), attendance, condonation, library, grievance rules |
| `GET` | `/api/college/academic-information` | Auth | BCA course info, IA exam structure, faculty directory, academic calendar |
| `GET` | `/api/syllabus` | Auth | Semester-wise SEP subjects (`semester`, `academic_year_id`, `search`) with units & outcomes |
| `GET` | `/api/resources` | Auth | Published question papers, study materials, lab manuals filtered by semester & subject |
| `POST` | `/api/admin/resources` | Admin | Upload/add academic resource |
| `GET` | `/api/admin/students` | Admin | List/search registered students, toggle active status |
| `PUT` | `/api/admin/college-info/:section` | Admin | Update college profile, hostel, transport, rules, facilities + audit log |
| `POST` | `/api/admin/syllabus` | Admin | Add/update subject, units, course outcomes per academic year |
| `POST` | `/api/admin/faculty` / `PUT` | Admin | Add/update/verify faculty directory entries |
| `GET` | `/api/admin/verification-queue` | Admin | Lists all `USER_REPORTED`, `PENDING_VERIFICATION`, `CONFLICTING`, and expiring records |
| `POST` | `/api/admin/verification/:entityType/:id` | Admin | Promote/resolve/mark `VERIFIED_OFFICIAL`, `CONFLICTING`, `OUTDATED`, or `ARCHIVED` |
| `GET` | `/api/admin/analytics` | Admin | AI usage stats, chat counts, RAG coverage, verification distribution, recent audit logs |

---

## 8. Gemini Function Calling Contracts (7 Mandatory Backend Tools)

All 7 tools are declared in `backend/src/tools/declarations.js` and executed strictly against live Supabase data in `backend/src/tools/executor.js`.

| # | Function Name | Parameters (Zod Schema) | Supabase Query & Behavior |
| :--- | :--- | :--- | :--- |
| `1` | `get_upcoming_events` | `{ days_ahead?: number (1..180, default 30), limit?: number (1..20, default 10) }` | Queries `events` where `is_published = true` and `start_date >= now()` and `start_date <= now() + days_ahead` ordered ascending |
| `2` | `search_events` | `{ query: string (min 2), include_past?: boolean (default false) }` | Case-insensitive `ilike` / FTS search across published `events.title`, `description`, `venue`, `organizer` |
| `3` | `get_event_details` | `{ event_id?: uuid, title_query?: string }` | Fetches full record for exact event ID or closest published title match |
| `4` | `get_events_by_category` | `{ category: enum('technical','coding','hackathon','workshop','seminar','sports','nss','academic','other'), upcoming_only?: boolean }` | Filters published `events` by normalized category |
| `5` | `get_academic_calendar` | `{ semester_number?: int (1..6), event_type?: string, upcoming_only?: boolean }` | Queries `academic_calendars` & published `examinations` joined with `academic_years` (`is_current = true`) |
| `6` | `search_college_notices` | `{ query?: string, category?: string, limit?: number }` | Queries published `announcements` ordered by `published_at DESC` |
| `7` | `search_facilities_information` | `{ topic: string, facility_type?: enum('all','hostel','transport','library','lab','sports','wifi','canteen','parking','support') }` | Queries `facilities`, `hostel_information`, `transport_routes`, `sports_facilities`, and `knowledge_items` returning records with exact `verification_status` and `source_reference` |
