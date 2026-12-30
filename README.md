
# CampusGenie

**Tagline:** *Your Smart AI Companion for Campus Life.*

CampusGenie is a full-stack, AI-powered college management and information assistant built specifically for **KLE Society's College of Bachelor of Computer Applications (BCA), Gokak** (affiliated with **Rani Channamma University, Belagavi**).

> **Project Status:** **Checkpoint 1 — Project Planning & Architecture (Awaiting Mentor Approval)**
> Application code implementation begins in Checkpoint 2 after this blueprint is verified.

---

## Target Institution

| Field | Details |
| :--- | :--- |
| **Institution** | KLE Society's College of BCA, Gokak |
| **Location** | Near Byalikata, Gokak – 591307, Belagavi District, Karnataka, India |
| **Official Website** | [https://klebcagokak.com/](https://klebcagokak.com/) |
| **Affiliating University** | Rani Channamma University, Belagavi (RCUB) |
| **Curriculum Framework** | State Education Policy (SEP) — BCA Semesters 1–6 |

---

## Core Capabilities & Modules

CampusGenie integrates **8 core modules** backed by a single **Supabase PostgreSQL + pgvector** backend and **Google Gemini AI** orchestration through an **Express.js** API server:

1. **AI Campus Chatbot** — Streaming SSE conversational assistant (`CampusGenie AI`) with conversation history, citations, prompt suggestions, copy, and regenerate.
2. **College Knowledge Assistant (RAG)** — Document ingestion (`PDF`, `DOCX`, `TXT`) into Supabase Storage, page/section-aware chunking, Gemini embeddings, hybrid vector + full-text retrieval, and strict citation/verification status enforcement.
3. **AI Study Planner** — Structured JSON timetable generation validated with Gemini `responseSchema` and Zod, persisted as interactive weekly schedules and completable study tasks.
4. **Campus Events Assistant (Function Calling)** — Real-time Gemini tool calling against live Supabase queries (`events`, `announcements`, `academic_calendars`, `facilities`) so no event dates or venues are hallucinated.
5. **Student Dashboard** — Unified student overview showing today's study tasks, progress metrics, upcoming events, announcements, quick rules, and chat shortcuts.
6. **College Admin Dashboard** — Complete CRUD, document upload/re-indexing, verification status management (`VERIFIED_OFFICIAL` vs `USER_REPORTED` vs `CONFLICTING` vs `OUTDATED`), student management, analytics, and immutable audit logs.
7. **Academic Resource Centre** — Semester-wise RCUB SEP BCA syllabus browser (subjects, codes, units, outcomes, practicals, academic years), question papers, and faculty study materials.
8. **Student Information & Facilities** — Verified and clearly labeled directories for working hours, dress code, attendance & condonation, library, labs, girls' hostel, Gokak bus transport, parking, sports, scholarships, placements, and student support.

---

## Technology Stack

- **Frontend:** React.js (Vite), TypeScript, Tailwind CSS, React Router, Lucide React, React Markdown, Zod
- **Backend:** Node.js, Express.js, REST API, Server-Sent Events (SSE), Zod, `pdf-parse` / `mammoth` (PDF & DOCX extraction), `express-rate-limit`, `helmet`, `multer`
- **AI Layer:** Google Gemini API via official `@google/genai` SDK (`gemini-2.5-flash` for chat, SSE, structured JSON & function calling; `gemini-embedding-001` / `gemini-embedding-2` at 768 dimensions for RAG embeddings)
- **Database & Infra:** Supabase PostgreSQL, Supabase Auth, Supabase Storage, `pgvector` (HNSW + GIN Hybrid Search), Row Level Security (RLS)

---

## Planned Repository Structure

```text
campusgenie/
├── frontend/
│   └── src/
│       ├── assets/
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── layouts/
│       ├── pages/
│       ├── services/
│       ├── styles/
│       └── utils/
├── backend/
│   └── src/
│       ├── agents/
│       ├── config/
│       ├── controllers/
│       ├── middleware/
│       ├── rag/
│       ├── routes/
│       ├── services/
│       ├── tools/
│       └── utils/
├── supabase/
│   ├── functions/
│   ├── migrations/
│   └── seed/
├── docs/
│   ├── CHECKPOINT_1_PLAN.md
│   ├── api/
│   │   └── api-specification.md
│   ├── architecture/
│   │   └── system-architecture.md
│   └── database/
│       └── schema-design.md
├── .gitignore
└── README.md
```

---

## Checkpoint 1 Documentation Index

- [Checkpoint 1 Master Project Plan](docs/CHECKPOINT_1_PLAN.md) — Requirements analysis, missing/conflicting info audit, user stories, 29 application screens, and 12-phase roadmap.
- [System, AI, RAG & Security Architecture](docs/architecture/system-architecture.md) — System diagrams, JWT/auth flow, Gemini integration strategy, RAG pipeline, and RBAC/RLS model.
- [Supabase Database Architecture](docs/database/schema-design.md) — ER diagram, 34 relational tables, verification metadata schema, `pgvector` hybrid search SQL, and RLS policy matrix.
- [REST & SSE API Specification](docs/api/api-specification.md) — Endpoint catalog, Zod schemas, SSE event protocol, and Gemini Function Calling tool contracts.
