# System, AI, RAG & Security Architecture — CampusGenie

**Institution:** KLE Society's College of BCA, Gokak (Affiliated to RCUB)
**Checkpoint:** 1 — Architecture & Security Design

---

## 1. High-Level System Architecture

All sensitive operations—including Google Gemini API calls, document ingestion, embeddings generation, function tool execution, and administrative mutations—are strictly isolated inside the **Express.js Backend**. The React frontend never holds a `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY`.

```mermaid
flowchart TD
    subgraph Client["React + Vite Frontend (Browser)"]
        UI["Public, Student & Admin UI"]
        SSEClient["SSE Chat Stream Client"]
        AuthClient["Supabase Auth Client (Anon Key)"]
    end

    subgraph Backend["Express.js API Server (Node.js)"]
        Gateway["CORS, Helmet, Rate Limiter & Zod Validation"]
        AuthMW["JWT Verification & Role Guard Middleware"]
        ChatCtrl["Chat & SSE Controller"]
        PlannerCtrl["AI Study Planner Controller"]
        RAGService["RAG Ingestion & Hybrid Retrieval Engine"]
        ToolExec["Gemini Function Calling Executor"]
        AdminCtrl["Admin & Verification Controllers"]
    end

    subgraph GoogleAI["Google Gemini AI (@google/genai)"]
        GeminiChat["gemini-2.5-flash (Streaming + Tools + JSON)"]
        GeminiEmbed["gemini-embedding-001 / 2 (768-dim Vectors)"]
    end

    subgraph Supabase["Supabase Platform"]
        SupaAuth["Supabase Auth (JWT + RBAC Claims)"]
        PG["PostgreSQL Database + RLS"]
        PGVec["pgvector (HNSW) + GIN Full-Text"]
        Storage["Supabase Storage (Private Buckets)"]
    end

    UI -->|"HTTPS REST + Bearer JWT"| Gateway
    SSEClient -->|"POST /api/chat/stream (SSE)"| Gateway
    AuthClient <-->|"Sign Up / Login / Reset"| SupaAuth

    Gateway --> AuthMW
    AuthMW --> ChatCtrl
    AuthMW --> PlannerCtrl
    AuthMW --> RAGService
    AuthMW --> AdminCtrl

    ChatCtrl -->|"1. Retrieve Context"| RAGService
    ChatCtrl <-->|"2. Stream & Tool Calls"| GeminiChat
    ChatCtrl <-->|"3. Execute Live Queries"| ToolExec
    ToolExec -->|"User-Scoped / Verified Read"| PG

    PlannerCtrl -->|"Structured JSON Schema"| GeminiChat
    PlannerCtrl -->|"Persist Plans & Tasks"| PG

    RAGService -->|"Extract & Embed"| GeminiEmbed
    RAGService <-->|"Vector + FTS Hybrid RPC"| PGVec
    AdminCtrl -->|"Upload / Manage Docs"| Storage
    AdminCtrl -->|"Verified Writes + Audit Logs"| PG
```

---

## 2. Authentication & Request Authorization Flow

CampusGenie uses **Supabase Authentication** with server-verified JWTs and a PostgreSQL `profiles` table holding authoritative application roles (`student`, `admin`, and future `faculty`).

```mermaid
sequenceDiagram
    actor User as Student / Admin
    participant FE as React Frontend
    participant SupaAuth as Supabase Auth
    participant API as Express Backend
    participant DB as Supabase Postgres (RLS)

    User->>FE: Enter Email & Password
    FE->>API: POST /api/auth/login (or Supabase signInWithPassword)
    API->>SupaAuth: Authenticate Credentials
    SupaAuth-->>API: Access JWT + Refresh Token + User ID
    API->>DB: Fetch profiles row (role, semester, active status)
    DB-->>API: User Profile (role = student | admin | faculty)
    API-->>FE: Session Tokens + Sanitized Profile

    Note over FE,API: Subsequent Protected Requests
    FE->>API: Request + Authorization: Bearer <JWT>
    API->>SupaAuth: Verify JWT (supabase.auth.getUser(jwt))
    SupaAuth-->>API: Authenticated auth.uid()
    API->>DB: Query profiles for role & is_active
    API->>DB: Create User-Scoped Supabase Client (with Bearer JWT)
    DB-->>API: Only rows permitted by RLS policies
    API-->>FE: JSON Response or SSE Stream
```

### Key Auth & Session Rules

1. **Dual Enforcement (Defense-in-Depth):**
   - **API Middleware Layer:** `requireAuth` validates the Supabase JWT via `supabase.auth.getUser(token)` and attaches `req.user` and `req.userSupabase` (an `@supabase/supabase-js` client initialized with the `ANON_KEY` and the caller's `Authorization: Bearer <token>` header so PostgreSQL `auth.uid()` and RLS policies execute on every query).
   - **Role Guards:** `requireRole('admin')` verifies `profile.role === 'admin'` and `profile.is_active === true` before allowing any institutional modification, document upload, or user management action.
   - **Database RLS Layer:** Even if a direct PostgREST call is attempted with the public `ANON_KEY`, PostgreSQL RLS blocks unauthorized reads/writes across student private tables and institutional admin tables.
2. **Service-Role Isolation:** `SUPABASE_SERVICE_ROLE_KEY` is restricted exclusively to server-side background/system tasks that legitimately span user boundaries (e.g., logging `admin_activity_logs` or `ai_usage_logs`, or admin document chunk ingestion after explicit `requireRole('admin')` verification).
3. **Registration Safety:** Self-registration (`/api/auth/register`) always assigns `role = 'student'`. Administrator and future faculty accounts can only be promoted/provisioned by an existing authorized administrator via database migration/admin management endpoints—never via a client-supplied `role` field.

---

## 3. Google Gemini AI Integration Strategy

CampusGenie integrates the official **`@google/genai`** Node.js SDK (`^1.x`), replacing legacy `@google/generative-ai` packages.

| Capability | Gemini Feature | Model | Backend Guardrails |
| :--- | :--- | :--- | :--- |
| **Conversational Chat** | `ai.models.generateContentStream` | `gemini-2.5-flash` | Dedicated system instruction, conversation windowing (last N turns + summary), RAG grounding, SSE formatting, error fallback |
| **Knowledge Embeddings** | `ai.models.embedContent` | `gemini-embedding-001` (or `gemini-embedding-2`) | `outputDimensionality: 768` (Matryoshka truncation for optimal HNSW storage & speed), batch chunk embedding |
| **AI Study Planner** | `ai.models.generateContent` with `responseMimeType: "application/json"` & `responseSchema` | `gemini-2.5-flash` | Strict Gemini `Type` schema + secondary **Zod validation** on Express backend before DB write or UI render |
| **Live Campus Actions** | `config.tools: [{ functionDeclarations }]` | `gemini-2.5-flash` | Server-side tool loop (max 3 tool rounds), Zod-validated tool arguments, real Supabase queries, graceful empty-state responses |

### Dedicated System Instruction Governance

The Section 15 **CampusGenie AI System Prompt** is injected server-side as `config.systemInstruction` on every chat request—never sent from or editable by the client. The backend dynamically augments the turn context with:
1. **Student Profile Context** (semester, division, course—without exposing sensitive PII like phone/USN to unnecessary prompts).
2. **Retrieved Knowledge & Document Chunks** tagged explicitly with `verification_status`, `source_reference`, `page_number`, `section_title`, and `effective_date`.
3. **Current Date/Time (`Asia/Kolkata`)** so relative queries ("this week", "today's hostel hours", "upcoming events") resolve accurately.

---

## 4. College Knowledge Assistant (RAG) Architecture

```mermaid
flowchart LR
    subgraph Ingestion["Admin Document Ingestion Pipeline"]
        Up["1. Admin Uploads PDF / DOCX / TXT"] --> Val["2. Validate MIME, Size <= 20MB & Metadata"]
        Val --> Store["3. Save to Private Supabase Storage Bucket"]
        Store --> Extract["4. Extract Text with Page & Section Markers"]
        Extract --> Chunk["5. Semantic Chunking (800 chars, 150 overlap)"]
        Chunk --> Embed["6. Gemini Embeddings (768-dim)"]
        Embed --> SaveDB["7. Insert documents + document_chunks (HNSW)"]
    end

    subgraph Retrieval["Student Question & Hybrid RAG Pipeline"]
        Q["1. Student Query"] --> QEmbed["2. Embed Query (768-dim)"]
        QEmbed --> Hybrid["3. Postgres Hybrid Search RPC (Vector + FTS RRF)"]
        Hybrid --> Filter["4. Rank & Filter by verification_status & expiry_date"]
        Filter --> Context["5. Build Grounded Prompt with Citations & Conflicts"]
        Context --> Answer["6. Gemini SSE Stream + Structured Citations Event"]
    end
```

### Detailed RAG Mechanics

1. **Supported File Parsing:**
   - **PDF (`pdf-parse` / `pdfjs-dist`):** Extracts text page-by-page (`page_number` recorded per page) and detects major uppercase/numbered headings (`section_title`).
   - **DOCX (`mammoth`):** Extracts structured HTML/text preserving heading hierarchy (`section_title`) and synthetic section/page markers where applicable.
   - **TXT / MD:** Normalizes UTF-8 line breaks and splits by markdown/text headings (`section_title`).
2. **Configurable Chunking:**
   - Default via `system_settings`: `chunk_size = 800` characters (~150–200 tokens), `chunk_overlap = 150` characters, preserving paragraph/sentence boundaries and carrying forward `page_number` and `section_title` into each `document_chunks` row.
3. **Hybrid Search (`hybrid_search_chunks` RPC — `SECURITY INVOKER`):**
   - Combines **pgvector cosine similarity** (`embedding <=> query_embedding`) with **PostgreSQL Full-Text Search** (`ts_rank_cd(fts, websearch_to_tsquery('english', query_text))`) using **Reciprocal Rank Fusion (RRF)**.
   - Why Hybrid Search? College queries frequently combine conceptual language ("what happens if my attendance is short?") with exact identifiers (`SEPBCA`, `24x7`, `₹500`, `RCUB`, `Wipro`, `8:30 AM`). Vector-only search misses exact codes; FTS-only misses paraphrasing.
4. **Verification Status & Policy Precedence Rules:**
   - **Priority 1:** `VERIFIED_OFFICIAL` records and active documents (`is_active = true`, not expired).
   - **Priority 2:** `USER_REPORTED` records — returned only with explicit attribution: *"User-reported (pending official verification)"*.
   - **Conflict Disclosure:** `CONFLICTING` records (e.g., Campus Wi-Fi availability, Anti-Ragging/Grievance committee status, Principal name spelling/notice diffs) trigger explicit two-sided disclosure explaining both sources and advising confirmation from the college office.
   - **Outdated/Archived Protection:** `OUTDATED` and `ARCHIVED` documents are excluded from default retrieval unless the user specifically asks for historical records or an admin queries archived versions, in which case they are clearly labeled as superseded/outdated.
   - **No-Answer Fallback:** When similarity/RRF confidence falls below the configured threshold (e.g., no matching verified/reported chunk or structured record), CampusGenie returns the exact fallback rule:
     > *"I couldn't find verified information about this in the available college records. Please contact the college office for confirmation."*
   - **Strict Anti-Hallucination Citation Rule:** Citations in SSE responses (`citations` payload + markdown footer) are populated directly from retrieved chunk/record metadata (`document_name`, `section_title`, `page_number`, `verification_status`)—never synthesized by Gemini from memory.

---

## 5. Gemini Function Calling Architecture (Live Database Actions)

When a student asks dynamic questions (events, holidays, exam schedules, notices, facilities), Gemini invokes declared tools executed exclusively by the Express backend against live Supabase tables:

```mermaid
sequenceDiagram
    actor Student
    participant Chat as Express Chat Engine
    participant Gemini as Gemini 2.5 Flash
    participant Tools as Tool Executor (Zod Checked)
    participant DB as Supabase Postgres

    Student->>Chat: "What tech events are happening this month?"
    Chat->>Gemini: User prompt + Tool Declarations (7 Tools)
    Gemini-->>Chat: functionCall: get_upcoming_events(days_ahead=30, category="technical")
    Chat->>Tools: Validate args with Zod schema
    Tools->>DB: SELECT from events WHERE is_published = true AND start_date >= CURRENT_DATE ...
    DB-->>Tools: Actual Event Rows (or empty array)
    Tools-->>Chat: functionResponse JSON payload
    Chat->>Gemini: Append tool result & stream grounded response
    Gemini-->>Chat: Token chunks formatting real DB rows
    Chat-->>Student: SSE tokens + tool_call metadata badge
```

### Guardrails for Function Calling

- Maximum 3 tool-calling hops per message to prevent infinite loops.
- All tool arguments validated strictly with Zod; invalid inputs return structured tool error messages rather than crashing or running unvalidated SQL.
- Empty DB results explicitly instruct Gemini to state no matching upcoming events/notices are currently published rather than inventing sample events.
- Read-only `SELECT` execution on published/publicly visible institutional tables only; students can never trigger write/admin tools via chat.

---

## 6. Access-Control, Security & Scalability Matrix

| Layer | Control Mechanism | Details |
| :--- | :--- | :--- |
| **Network & HTTP** | `helmet`, strict CORS, `express-rate-limit` | Separate rate limits: Auth endpoints (10 req/15m), AI Chat/Planner (30 req/15m), General API (120 req/15m) |
| **Secrets Management** | `.env` validation on startup (`zod`) | `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` never leave `backend/` |
| **File Upload Security** | `multer` memory buffer + MIME/magic-byte check | Only `.pdf`, `.docx`, `.txt`; max 20 MB; filenames sanitized; stored in private Supabase bucket (`college-documents`) |
| **Input Validation** | `zod` middleware across params, query & body | Rejects malformed UUIDs, oversized prompts (>4000 chars), invalid enum statuses |
| **Database Isolation** | PostgreSQL RLS on all 34 tables | Student cannot read other students' profiles, chats, messages, plans, or tasks; only admins mutate college data |
| **AI Output Safety** | Zod re-validation of Study Planner JSON | Rejects malformed AI schedules, clamps task times/durations, retries once on schema failure before returning structured HTTP 502 error |
| **Auditability** | `admin_activity_logs` & `ai_usage_logs` | Every admin create/update/verify/delete logs actor UUID, entity, before/after snapshot, and timestamp |
| **Future Faculty Readiness** | `role = 'faculty'` enum + `faculty.profile_id` FK | Enables future faculty logins to manage subject resources, study materials, and announcements without schema migration |
