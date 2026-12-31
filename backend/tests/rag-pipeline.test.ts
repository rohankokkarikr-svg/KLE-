import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chunkExtractedSegments } from '../src/rag/chunker.js';
import { extractDocumentSegments, validateUploadedFile } from '../src/rag/extractor.js';
import { DEFAULT_FALLBACK_MESSAGE } from '../src/rag/retriever.js';

const mockGetClaims = vi.fn();
const mockProfileSelectSingle = vi.fn();
const mockRpc = vi.fn();
const mockEmbedContent = vi.fn();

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
  createPartFromFunctionResponse: vi.fn(() => ({ functionResponse: {} })),
  GoogleGenAI: class {
    models = {
      embedContent: mockEmbedContent,
    };
  },
}));

vi.mock('../src/config/supabase.js', () => ({
  getSupabasePublicClient: () => ({
    auth: {
      getClaims: mockGetClaims,
      getUser: vi.fn(),
    },
  }),
  createUserSupabaseClient: () => ({
    rpc: mockRpc,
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
      if (table === 'system_settings') {
        return {
          select: () => ({
            in: async () => ({ data: [], error: null }),
          }),
        };
      }
      if (table === 'college_profile') {
        return {
          select: () => ({
            limit: () => ({
              maybeSingle: async () => ({
                data: {
                  college_name: "KLE Society's College of BCA, Gokak",
                  address: 'Near Byalikata, Gokak',
                  website_url: 'https://klebcagokak.com/',
                  university_name: 'RCUB',
                  principal_name: 'Prof. Prashant M. Kivati',
                  verification_status: 'VERIFIED_OFFICIAL',
                  source_reference: 'https://klebcagokak.com/',
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'knowledge_items') {
        return {
          select: () => ({
            eq: () => ({
              not: () => ({
                limit: () => ({
                  returns: async () => ({ data: [], error: null }),
                }),
              }),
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

describe('Checkpoint 3 RAG Extraction, Chunking & Security', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockEmbedContent.mockResolvedValue({
      embeddings: [{ values: new Array(768).fill(0.05) }],
    });
  });

  it('rejects spoofed PDF files failing %PDF- magic byte check', () => {
    const fakePdf = {
      originalname: 'malicious.pdf',
      mimetype: 'application/pdf',
      size: 20,
      buffer: Buffer.from('MZ_NOT_A_PDF_HEADER'),
    } as Express.Multer.File;

    expect(() => validateUploadedFile(fakePdf)).toThrowError(/valid PDF/i);
  });

  it('extracts TXT headings as sectionTitle and chunks with configurable size and overlap', async () => {
    const sampleTxt = [
      '# Dress Code & Attendance',
      'Students must wear blazer and formal shoes every Monday and Tuesday. Institutional photo ID cards are mandatory during classes and practicals.',
      '',
      '# Library Return Policy',
      'All undergraduate students must return borrowed library books at least one month before final semester examinations.',
    ].join('\n');

    const segments = await extractDocumentSegments(Buffer.from(sampleTxt, 'utf8'), 'txt');
    expect(segments).toHaveLength(2);
    expect(segments[0]?.sectionTitle).toBe('Dress Code & Attendance');
    expect(segments[1]?.sectionTitle).toBe('Library Return Policy');

    const chunks = chunkExtractedSegments(
      [{ pageNumber: 9, sectionTitle: 'Dress Code & Attendance', text: segments[0]!.text.repeat(5) }],
      250,
      50
    );
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.pageNumber).toBe(9);
    expect(chunks[0]?.sectionTitle).toBe('Dress Code & Attendance');
    expect(chunks[0]?.chunkContent.length).toBeLessThanOrEqual(250);
  });

  it('blocks student role from uploading documents via POST /api/documents/upload (403)', async () => {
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

    const res = await request(app)
      .post('/api/documents/upload')
      .set('Authorization', 'Bearer student-jwt');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns exact fallback message when POST /api/knowledge/search finds no reliable match', async () => {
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
    mockRpc.mockResolvedValue({ data: [], error: null });

    const res = await request(app)
      .post('/api/knowledge/search')
      .set('Authorization', 'Bearer student-jwt')
      .send({ query: 'Does the college offer aerospace engineering scholarships?' });

    expect(res.status).toBe(200);
    expect(res.body.data.noReliableAnswer).toBe(true);
    expect(res.body.data.fallbackMessage).toBe(DEFAULT_FALLBACK_MESSAGE);
    expect(res.body.data.chunks).toHaveLength(0);
  });

  it('returns document chunk citations with page_number and section_title from hybrid_search_chunks', async () => {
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
    mockRpc.mockResolvedValue({
      data: [
        {
          id: 'chunk-1',
          document_id: 'doc-1',
          document_name: "Students' Code of Conduct",
          category: 'attendance',
          page_number: 9,
          section_title: 'Dress Code & Attendance',
          chunk_content: 'Students need at least 75% attendance in every subject.',
          verification_status: 'VERIFIED_OFFICIAL',
          effective_date: '2024-06-01',
          expiry_date: null,
          source_reference: "KLE BBA & BCA Students' Code of Conduct",
          similarity_score: 0.89,
          combined_score: 0.041,
        },
      ],
      error: null,
    });

    const res = await request(app)
      .post('/api/knowledge/search')
      .set('Authorization', 'Bearer student-jwt')
      .send({ query: 'What is the minimum attendance required?', includeOutdated: true });

    expect(res.status).toBe(200);
    expect(res.body.data.noReliableAnswer).toBe(false);
    expect(res.body.data.citations[0]).toMatchObject({
      source_kind: 'document',
      document_name: "Students' Code of Conduct",
      section_title: 'Dress Code & Attendance',
      page_number: 9,
      verification_status: 'VERIFIED_OFFICIAL',
    });
    // Students cannot force includeOutdated=true on RPC
    expect(mockRpc).toHaveBeenCalledWith(
      'hybrid_search_chunks',
      expect.objectContaining({ include_outdated: false })
    );
  });

  it('retrieves VERIFIED_OFFICIAL faculty records for Aishwarya madam teaching & 4th sem class teacher queries', async () => {
    const { searchCollegeKnowledge } = await import('../src/rag/retriever.js');
    const mockFacultySupabase = {
      rpc: async () => ({ data: [], error: null }),
      from: (table: string) => {
        if (table === 'documents') {
          return { select: () => ({ eq: async () => ({ count: 0, error: null }) }) };
        }
        if (table === 'system_settings') {
          return { select: () => ({ in: async () => ({ data: [], error: null }) }) };
        }
        if (table === 'college_profile') {
          return { select: () => ({ limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) };
        }
        if (table === 'knowledge_items') {
          return {
            select: () => ({
              eq: () => ({
                not: () => ({
                  limit: () => ({
                    returns: async () => ({ data: [], error: null }),
                  }),
                }),
              }),
            }),
          };
        }
        if (table === 'faculty') {
          return {
            select: () => ({
              eq: () => ({
                limit: async () => ({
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
                      verification_status: 'VERIFIED_OFFICIAL',
                      source_reference:
                        'Official College Faculty & 4th Semester Record + https://klebcagokak.com/index.php/faculty/',
                      content:
                        "Aishwarya R. Desai (Aishwarya Madam), Lecturer (MCA) at KLE Society's College of BCA, Gokak. Official verified record: Yes, around 90% chances that Aishwarya madam teaches 4th Semester BCA students and serves as the 4th Semester Class Teacher.",
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        return { select: () => ({ order: async () => ({ data: [], error: null }) }) };
      },
    } as never;

    const rag = await searchCollegeKnowledge(
      mockFacultySupabase,
      'Does Aishwarya madam teach and is she class teacher for 4 sem students?'
    );
    expect(rag.noReliableAnswer).toBe(false);
    expect(rag.contextText).toContain('Aishwarya R. Desai');
    expect(rag.contextText).toContain('around 90% chances');
    expect(rag.citations.some((c) => c.verification_status === 'VERIFIED_OFFICIAL' && c.category === 'faculty')).toBe(
      true
    );
  });
});
