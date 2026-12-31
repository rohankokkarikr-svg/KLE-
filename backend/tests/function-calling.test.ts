import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { streamCampusGenieReply } from '../src/services/gemini.service.js';
import {
  clearOfficialWebsiteCache,
  stripHtmlToText,
} from '../src/services/officialWebsite.service.js';
import { executeCampusTool } from '../src/tools/executor.js';

const mockGetClaims = vi.fn();
const mockProfileSelectSingle = vi.fn();
const mockGenerateContentStream = vi.fn();

vi.mock('../src/config/env.js', () => ({
  env: {
    NODE_ENV: 'test',
    PORT: 5000,
    FRONTEND_URL: 'http://localhost:5173',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLIC_KEY: 'sb_publishable_test_key',
    SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key',
    GEMINI_API_KEY: 'test_gemini_key',
    GEMINI_CHAT_MODEL: 'gemini-3.5-flash',
    GEMINI_EMBEDDING_MODEL: 'gemini-embedding-001',
    isSupabaseConfigured: true,
    isSupabaseAdminConfigured: true,
    isGeminiConfigured: true,
  },
}));

vi.mock('@google/genai', () => ({
  Type: {
    OBJECT: 'OBJECT',
    ARRAY: 'ARRAY',
    STRING: 'STRING',
    INTEGER: 'INTEGER',
    BOOLEAN: 'BOOLEAN',
  },
  createPartFromFunctionResponse: vi.fn((id: string, name: string, response: unknown) => ({
    functionResponse: { id, name, response },
  })),
  GoogleGenAI: class {
    models = {
      generateContent: vi.fn(),
      generateContentStream: mockGenerateContentStream,
      embedContent: vi.fn(),
    };
  },
}));

vi.mock('../src/config/supabase.js', () => ({
  getSupabasePublicClient: () => ({
    auth: { getClaims: mockGetClaims, getUser: vi.fn() },
    from: () => ({
      select: () => ({
        eq: () => ({
          gte: () => ({
            order: () => ({ limit: async () => ({ data: [], error: null }) }),
          }),
          order: async () => ({ data: [], error: null }),
        }),
      }),
    }),
  }),
  createUserSupabaseClient: () => ({
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: mockProfileSelectSingle,
            }),
          }),
        };
      }
      return {
        select: () => ({ order: async () => ({ data: [], error: null }) }),
      };
    },
  }),
}));

const { createApp } = await import('../src/app.js');

describe('Checkpoint 5 Gemini Function Calling Tools & Admin Event Security', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    clearOfficialWebsiteCache();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('executes get_upcoming_events and returns real database rows', async () => {
    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            gte: () => ({
              lte: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [
                      {
                        id: 'evt-1',
                        title: 'Inception Tech Fest 2027',
                        category: 'technical',
                        venue: 'KLE BCA Seminar Hall',
                        start_date: '2027-01-10T10:00:00.000Z',
                      },
                    ],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as never;

    const result = await executeCampusTool('get_upcoming_events', { days_ahead: 30, limit: 5 }, fakeSupabase);
    expect(result.summary.ok).toBe(true);
    expect(result.summary.resultCount).toBe(1);
    expect((result.payload.events as Array<{ title: string }>)[0]?.title).toBe(
      'Inception Tech Fest 2027'
    );
  });

  it('rejects invalid function arguments cleanly without crashing', async () => {
    const fakeSupabase = {} as never;

    const res1 = await executeCampusTool('get_events_by_category', { category: 'invalid_cat' }, fakeSupabase);
    expect(res1.summary.ok).toBe(false);
    expect(res1.payload.error).toBe('Invalid category parameter');

    const res2 = await executeCampusTool('get_event_details', {}, fakeSupabase);
    expect(res2.summary.ok).toBe(false);
  });

  it('returns anti-hallucination note when upcoming events list is empty', async () => {
    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            gte: () => ({
              lte: () => ({
                order: () => ({
                  limit: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as never;

    const result = await executeCampusTool('get_upcoming_events', { days_ahead: 7 }, fakeSupabase);
    expect(result.summary.ok).toBe(true);
    expect(result.summary.resultCount).toBe(0);
    expect(String(result.payload.note)).toContain('Do NOT fabricate');
  });

  it('handles Supabase database errors gracefully inside tool executor', async () => {
    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            or: () => ({
              order: () => ({
                limit: () => ({
                  gte: async () => ({ data: null, error: { message: 'connection timeout' } }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as never;

    const result = await executeCampusTool('search_events', { query: 'hackathon' }, fakeSupabase);
    expect(result.summary.ok).toBe(false);
    expect(result.payload.error).toBe('connection timeout');
  });

  it('blocks students from creating or deleting official events via /api/admin/events (403)', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'stu-1', email: 's@kle.edu', is_anonymous: false } },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: {
        id: 'stu-1',
        email: 's@kle.edu',
        full_name: 'Student',
        role: 'student',
        is_active: true,
      },
      error: null,
    });

    const createRes = await request(app)
      .post('/api/admin/events')
      .set('Authorization', 'Bearer student-jwt')
      .send({
        title: 'Fake Student Event',
        category: 'coding',
        description: 'Unauthorized event',
        venue: 'Auditorium',
        start_date: '2027-02-01T10:00:00.000Z',
      });

    expect(createRes.status).toBe(403);
    expect(createRes.body.error.code).toBe('FORBIDDEN');
  });

  it('streams incremental text tokens and executes live tool calls in streamCampusGenieReply', async () => {
    async function* toolCallStream() {
      yield {
        candidates: [
          {
            content: {
              role: 'model',
              parts: [
                {
                  functionCall: {
                    id: 'fc-1',
                    name: 'get_upcoming_events',
                    args: { days_ahead: 7 },
                  },
                },
              ],
            },
          },
        ],
      };
    }

    async function* textReplyStream() {
      yield {
        candidates: [{ content: { role: 'model', parts: [{ text: 'Hello ' }] } }],
      };
      yield {
        candidates: [{ content: { role: 'model', parts: [{ text: 'KLE BCA!' }] } }],
      };
    }

    mockGenerateContentStream
      .mockResolvedValueOnce(toolCallStream())
      .mockResolvedValueOnce(textReplyStream());

    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            gte: () => ({
              lte: () => ({
                order: () => ({
                  limit: async () => ({
                    data: [{ id: 'ev-1', title: 'Tech Talk' }],
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      }),
    } as never;

    const events: Array<{ type: string; text?: string; summary?: { name: string } }> = [];
    const gen = streamCampusGenieReply({
      profile: {
        id: 'stu-1',
        email: 's@kle.edu',
        full_name: 'Student',
        role: 'student',
        usn: null,
        course_id: null,
        semester_number: 3,
        division: 'A',
        phone: null,
        preferred_study_time: 'evening',
        avatar_url: null,
        is_active: true,
        created_at: '',
        updated_at: '',
      },
      supabase: fakeSupabase,
      history: [],
      userMessage: 'What events are happening?',
      collegeContext: '',
    });

    let doneValue: unknown = null;
    while (true) {
      const next = await gen.next();
      if (next.done) {
        doneValue = next.value;
        break;
      }
      events.push(next.value);
    }

    expect(events.some((e) => e.type === 'tool_call' && e.summary?.name === 'get_upcoming_events')).toBe(
      true
    );
    expect(events.filter((e) => e.type === 'token').map((e) => e.text).join('')).toBe(
      'Hello KLE BCA!'
    );
    expect((doneValue as { toolCalls: unknown[] }).toolCalls).toHaveLength(1);
    expect(mockGenerateContentStream.mock.calls[0]?.[0]?.config?.thinkingConfig).toEqual({
      thinkingLevel: 'MINIMAL',
    });
  });

  it('executes fetch_official_website_info using live klebcagokak.com HTML while blocking off-domain links', async () => {
    const mockFetch = vi.fn(async (url: string) => {
      if (url === 'https://klebcagokak.com/') {
        return new Response(
          '<header>Menu</header><a href="https://evil-domain.example/phish">Bad</a><a href="https://klebcagokak.com/index.php/events/">Events</a><main>Welcome to KLE BCA Gokak.</main>',
          { status: 200 }
        );
      }
      if (url === 'https://klebcagokak.com/index.php/events/') {
        return new Response(
          '<script>alert(1)</script><nav>Nav Menu</nav><main><h1>Events Organized</h1><p>Inception 8.0 and Sayonara 5.0 at KLE BCA Gokak.</p></main>',
          { status: 200 }
        );
      }
      if (url === 'https://klebcagokak.com/index.php/seminar-workshop/') {
        return new Response(
          '<main><p>Android Workshop and Placement Training seminars.</p></main>',
          { status: 200 }
        );
      }
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', mockFetch);

    const res = await executeCampusTool(
      'fetch_official_website_info',
      { query: 'upcoming events', topic: 'events' },
      {} as never
    );

    expect(res.summary.ok).toBe(true);
    expect(res.summary.resultCount).toBe(2);
    const pages = res.payload.pages as Array<{ title: string; url: string; excerpt: string }>;
    expect(pages.every((p) => p.url.startsWith('https://klebcagokak.com/'))).toBe(true);
    expect(pages[0]?.excerpt).toContain('Inception 8.0');
    expect(pages[0]?.excerpt).not.toContain('alert(1)');
    expect(stripHtmlToText('<nav>Menu</nav><div>Official Content</div>')).toBe('Official Content');
  });

  it('executes search_faculty_information and returns VERIFIED_OFFICIAL Aishwarya R. Desai 4th sem record', async () => {
    const fakeSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: [
                {
                  id: 'fac-aishwarya',
                  full_name: 'Aishwarya R. Desai',
                  designation: 'Lecturer',
                  qualification: 'MCA',
                  special_roles: [
                    '4th Semester Teaching Faculty',
                    '4th Semester Class Teacher (around 90% chances)',
                  ],
                  is_teaching: true,
                  verification_status: 'VERIFIED_OFFICIAL',
                  source_reference:
                    'Official College Faculty & 4th Semester Record + https://klebcagokak.com/index.php/faculty/',
                  content:
                    "Aishwarya R. Desai (Aishwarya Madam), Lecturer (MCA). Official verified record: Yes, around 90% chances that Aishwarya madam teaches 4th Semester BCA students and serves as the 4th Semester Class Teacher.",
                },
              ],
              error: null,
            }),
          }),
        }),
      }),
    } as never;

    const res = await executeCampusTool(
      'search_faculty_information',
      { query: 'Aishwarya class teacher', semester_number: 4 },
      fakeSupabase
    );

    expect(res.summary.ok).toBe(true);
    expect(res.summary.resultCount).toBe(1);
    const faculty = res.payload.faculty as Array<{
      full_name: string;
      verification_status: string;
      content: string;
    }>;
    expect(faculty[0]?.full_name).toBe('Aishwarya R. Desai');
    expect(faculty[0]?.verification_status).toBe('VERIFIED_OFFICIAL');
    expect(faculty[0]?.content).toContain('90% chances');
  });
});
