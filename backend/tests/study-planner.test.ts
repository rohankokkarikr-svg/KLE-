import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetClaims = vi.fn();
const mockProfileSelectSingle = vi.fn();
const mockGenerateContent = vi.fn();
const mockInsertPlanSingle = vi.fn();
const mockInsertTasksSelect = vi.fn();
const mockTaskUpdateSingle = vi.fn();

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
      generateContent: mockGenerateContent,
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
      if (table === 'study_plans') {
        return {
          insert: () => ({
            select: () => ({
              single: mockInsertPlanSingle,
            }),
          }),
          delete: () => ({ eq: async () => ({ error: null }) }),
        };
      }
      if (table === 'study_tasks') {
        return {
          insert: () => ({
            select: () => ({
              order: () => ({
                order: () => ({
                  returns: mockInsertTasksSelect,
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: () => ({
                select: () => ({
                  single: mockTaskUpdateSingle,
                }),
              }),
            }),
          }),
        };
      }
      return {
        insert: async () => ({ error: null }),
      };
    },
  }),
}));

const { createApp } = await import('../src/app.js');

describe('Checkpoint 4 AI Study Planner API & Schema Validation', () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetClaims.mockResolvedValue({
      data: { claims: { sub: 'stu-1', email: 's@kle.edu', is_anonymous: false } },
      error: null,
    });
    mockProfileSelectSingle.mockResolvedValue({
      data: {
        id: 'stu-1',
        email: 's@kle.edu',
        full_name: 'Student One',
        role: 'student',
        is_active: true,
      },
      error: null,
    });
  });

  it('rejects unauthenticated requests to /api/study-planner/generate with 401', async () => {
    const res = await request(app).post('/api/study-planner/generate').send({});
    expect(res.status).toBe(401);
  });

  it('validates and rejects malformed AI JSON output with 502 without saving to DB', async () => {
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        plan_title: 'Broken Plan',
        duration_days: 7,
        subjects: ['Java'],
        schedule: [
          {
            day: 'Monday',
            day_number: 1,
            tasks: [{ subject: 'Java', start_time: 'INVALID_TIME' }],
          },
        ],
      }),
    });

    const res = await request(app)
      .post('/api/study-planner/generate')
      .set('Authorization', 'Bearer student-jwt')
      .send({
        course: 'BCA',
        semester: 3,
        subjects: ['Java', 'Python'],
        examination_date: '2027-01-20',
        daily_available_hours: 3,
        difficult_subjects: ['Java'],
        preferred_study_time: 'evening',
        duration_days: 7,
      });

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('AI_SCHEMA_VALIDATION_FAILED');
    expect(mockInsertPlanSingle).not.toHaveBeenCalled();
  });

  it('generates valid structured study plan, persists to Supabase, and calculates progress', async () => {
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        plan_title: 'BCA Semester 3 Exam Plan',
        duration_days: 7,
        subjects: ['Java', 'Python', 'Operating Systems'],
        schedule: [
          {
            day: 'Monday',
            day_number: 1,
            tasks: [
              {
                subject: 'Java',
                start_time: '18:00',
                end_time: '19:30',
                topic: 'OOP & Inheritance',
                activity: 'Concept review and coding exercises',
                task_type: 'concept',
                priority: 'High',
                completed: false,
              },
              {
                subject: 'Python',
                start_time: '19:45',
                end_time: '21:00',
                topic: 'Data Structures & Lists',
                activity: 'Practice problems',
                task_type: 'practice',
                priority: 'Medium',
                completed: false,
              },
            ],
          },
        ],
      }),
    });

    mockInsertPlanSingle.mockResolvedValue({
      data: {
        id: '11111111-1111-4111-8111-111111111111',
        user_id: 'stu-1',
        plan_title: 'BCA Semester 3 Exam Plan',
        course_name: 'BCA',
        semester_number: 3,
        duration_days: 7,
      },
      error: null,
    });

    mockInsertTasksSelect.mockResolvedValue({
      data: [
        { id: 't1', subject_name: 'Java', completed: false, priority: 'High' },
        { id: 't2', subject_name: 'Python', completed: false, priority: 'Medium' },
      ],
      error: null,
    });

    const res = await request(app)
      .post('/api/study-planner/generate')
      .set('Authorization', 'Bearer student-jwt')
      .send({
        course: 'BCA',
        semester: 3,
        subjects: ['Java', 'Python', 'Operating Systems'],
        examination_date: '2027-01-20',
        daily_available_hours: 3,
        difficult_subjects: ['Java'],
        preferred_study_time: 'evening',
        duration_days: 7,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.plan.plan_title).toBe('BCA Semester 3 Exam Plan');
    expect(res.body.data.tasks).toHaveLength(2);
    expect(res.body.data.progress).toEqual({
      totalTasks: 2,
      completedTasks: 0,
      progressPercent: 0,
    });
  });

  it('toggles study task completion via PATCH /api/study-planner/tasks/:taskId', async () => {
    mockTaskUpdateSingle.mockResolvedValue({
      data: {
        id: '22222222-2222-4222-8222-222222222222',
        topic: 'OOP & Inheritance',
        completed: true,
        priority: 'High',
      },
      error: null,
    });

    const res = await request(app)
      .patch('/api/study-planner/tasks/22222222-2222-4222-8222-222222222222')
      .set('Authorization', 'Bearer student-jwt')
      .send({ completed: true });

    expect(res.status).toBe(200);
    expect(res.body.data.task.completed).toBe(true);
  });

  it('automatically falls back to alternate Flash model when primary model returns 503 UNAVAILABLE', async () => {
    const busyErr = Object.assign(
      new Error('This model is currently experiencing high demand.'),
      { status: 503 }
    );
    mockGenerateContent
      .mockRejectedValueOnce(busyErr)
      .mockResolvedValueOnce({
        text: JSON.stringify({
          plan_title: 'BCA Sem 3 Fallback Plan',
          duration_days: 7,
          subjects: ['C'],
          schedule: [
            {
              day: 'Monday',
              day_number: 1,
              tasks: [
                {
                  subject: 'C',
                  start_time: '18:00',
                  end_time: '19:00',
                  topic: 'Pointers',
                  activity: 'Practice',
                  task_type: 'concept',
                  priority: 'High',
                  completed: false,
                },
              ],
            },
          ],
        }),
      });

    mockInsertPlanSingle.mockResolvedValue({
      data: {
        id: '33333333-3333-4333-8333-333333333333',
        user_id: 'stu-1',
        plan_title: 'BCA Sem 3 Fallback Plan',
        course_name: 'BCA',
        semester_number: 3,
        duration_days: 7,
      },
      error: null,
    });
    mockInsertTasksSelect.mockResolvedValue({
      data: [{ id: 't-fb', subject_name: 'C', completed: false, priority: 'High' }],
      error: null,
    });

    const res = await request(app)
      .post('/api/study-planner/generate')
      .set('Authorization', 'Bearer student-jwt')
      .send({
        course: 'BCA',
        semester: 3,
        subjects: ['C'],
        examination_date: '2027-01-19',
        daily_available_hours: 5,
        preferred_study_time: 'evening',
        duration_days: 7,
      });

    expect(res.status).toBe(201);
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(mockGenerateContent.mock.calls[1]?.[0]?.model).toBe('gemini-3.5-flash-lite');
  });

  it('returns clear 503 AI_SERVICE_UNAVAILABLE instead of 500 when all Gemini models return 503', async () => {
    const busyErr = Object.assign(new Error('High demand'), { status: 503 });
    mockGenerateContent.mockRejectedValue(busyErr);

    const res = await request(app)
      .post('/api/study-planner/generate')
      .set('Authorization', 'Bearer student-jwt')
      .send({
        course: 'BCA',
        semester: 3,
        subjects: ['Java'],
        examination_date: '2027-01-19',
        daily_available_hours: 3,
        preferred_study_time: 'evening',
        duration_days: 7,
      });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AI_SERVICE_UNAVAILABLE');
  });
});
