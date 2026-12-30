import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetClaims = vi.fn();
const mockGetUser = vi.fn();
const mockProfileSelectSingle = vi.fn();
const mockProfileUpdateSingle = vi.fn();
const mockConversationsOrder = vi.fn();
const mockAdminCountQuery = vi.fn();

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

vi.mock('../src/config/supabase.js', () => ({
  getSupabasePublicClient: () => ({
    auth: {
      getClaims: mockGetClaims,
      getUser: mockGetUser,
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      resetPasswordForEmail: vi.fn(),
    },
    from: () => ({
      select: () => ({
        limit: () => ({ maybeSingle: async () => ({ data: { college_name: 'KLE BCA Gokak' }, error: null }) }),
        eq: async () => ({ data: [], error: null }),
      }),
    }),
  }),
  createUserSupabaseClient: () => ({
    auth: { signOut: vi.fn() },
    from: (table: string) => {
      if (table === 'profiles') {
        return {
          select: (_cols?: string, opts?: { count?: string; head?: boolean }) => ({
            eq: (col: string, val: string) => {
              if (opts?.head && col === 'role' && val === 'student') {
                return mockAdminCountQuery();
              }
              return { single: mockProfileSelectSingle };
            },
          }),
          update: () => ({
            eq: () => ({
              select: () => ({
                single: mockProfileUpdateSingle,
              }),
            }),
          }),
        };
      }
      if (table === 'conversations') {
        return {
          select: () => ({
            eq: () => ({
              order: mockConversationsOrder,
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: mockAdminCountQuery,
          in: mockAdminCountQuery,
          order: () => ({ limit: async () => ({ data: [], error: null }) }),
        }),
      };
    },
  }),
}));

const { createApp } = await import('../src/app.js');

describe('CampusGenie Auth & Protected Routes Middleware', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminCountQuery.mockResolvedValue({ count: 3, error: null });
    mockConversationsOrder.mockResolvedValue({ data: [], error: null });
  });

  it('allows public health check without auth', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.service).toBe('campusgenie-backend');
  });

  it('blocks unauthenticated access to protected routes with 401', async () => {
    const [meRes, chatRes, adminRes] = await Promise.all([
      request(app).get('/api/auth/me'),
      request(app).get('/api/chat/conversations'),
      request(app).get('/api/admin/overview'),
    ]);

    expect(meRes.status).toBe(401);
    expect(chatRes.status).toBe(401);
    expect(adminRes.status).toBe(401);
  });

  it('rejects anonymous Supabase JWT sessions with 401', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'anon-1', is_anonymous: true } },
      error: null,
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer anon-jwt');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects disabled user accounts with 403 ACCOUNT_DISABLED', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'student-1', email: 's@kle.edu', is_anonymous: false } },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: {
        id: 'student-1',
        email: 's@kle.edu',
        full_name: 'Asha Patil',
        role: 'student',
        is_active: false,
      },
      error: null,
    });

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer valid-jwt');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');
  });

  it('allows authenticated student to access /api/auth/me and /api/chat/conversations, but blocks /api/admin/*', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'student-1', email: 's@kle.edu', is_anonymous: false } },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: {
        id: 'student-1',
        email: 's@kle.edu',
        full_name: 'Asha Patil',
        role: 'student',
        semester_number: 3,
        division: 'A',
        is_active: true,
      },
      error: null,
    });

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer valid-student-jwt');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.profile.role).toBe('student');

    const convRes = await request(app)
      .get('/api/chat/conversations')
      .set('Authorization', 'Bearer valid-student-jwt');
    expect(convRes.status).toBe(200);

    const adminRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer valid-student-jwt');
    expect(adminRes.status).toBe(403);
    expect(adminRes.body.error.code).toBe('FORBIDDEN');
  });

  it('allows authenticated admin to access /api/admin/overview', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'admin-1', email: 'admin@klebcagokak.com', is_anonymous: false } },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: {
        id: 'admin-1',
        email: 'admin@klebcagokak.com',
        full_name: 'Prof. Prashant M. Kivati',
        role: 'admin',
        is_active: true,
      },
      error: null,
    });

    const adminRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', 'Bearer valid-admin-jwt');

    expect(adminRes.status).toBe(200);
    expect(adminRes.body.success).toBe(true);
    expect(adminRes.body.data.metrics.totalStudents).toBe(3);
  });

  it('blocks privilege escalation attempt on PUT /api/auth/profile and POST /api/auth/register', async () => {
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'student-1', email: 's@kle.edu', is_anonymous: false } },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: {
        id: 'student-1',
        email: 's@kle.edu',
        full_name: 'Asha Patil',
        role: 'student',
        is_active: true,
      },
      error: null,
    });

    const escalateProfileRes = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', 'Bearer valid-student-jwt')
      .send({ role: 'admin', full_name: 'Hacker' });
    expect(escalateProfileRes.status).toBe(400);
    expect(escalateProfileRes.body.error.code).toBe('VALIDATION_ERROR');

    const escalateSignupRes = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'newstudent@kle.edu',
        password: 'Password123!',
        full_name: 'New Student',
        role: 'admin',
      });
    expect(escalateSignupRes.status).toBe(400);
    expect(escalateSignupRes.body.error.code).toBe('VALIDATION_ERROR');
  });
});
