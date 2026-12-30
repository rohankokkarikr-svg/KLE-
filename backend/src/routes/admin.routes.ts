import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { AppError, sendSuccess } from '../utils/http.js';

export const adminRouter = Router();

// Every admin route requires BOTH valid authentication AND verified 'admin' role
adminRouter.use(requireAuth, requireRole('admin'));

const uuidParams = z.object({ id: z.string().uuid() });

const verificationEnum = z.enum([
  'VERIFIED_OFFICIAL',
  'USER_REPORTED',
  'PENDING_VERIFICATION',
  'CONFLICTING',
  'OUTDATED',
  'ARCHIVED',
]);

const sourceTypeEnum = z.enum([
  'OFFICIAL_DOCUMENT',
  'OFFICIAL_WEBSITE',
  'UNIVERSITY_SYLLABUS',
  'ADMIN_ENTRY',
  'USER_REPORTED',
  'EXTERNAL_REFERENCE',
]);

const updateStudentSchema = z
  .object({
    is_active: z.boolean().optional(),
    role: z.enum(['student', 'admin', 'faculty']).optional(),
    semester_number: z.coerce.number().int().min(1).max(6).optional(),
    division: z.enum(['A', 'B', 'C']).optional(),
  })
  .strict();

const verifyKnowledgeSchema = z
  .object({
    verification_status: verificationEnum,
    title: z.string().trim().min(3).max(200).optional(),
    content: z.string().trim().min(5).optional(),
    source_reference: z.string().trim().min(2).max(400).optional(),
    conflict_note: z.string().trim().max(500).nullable().optional(),
    effective_date: z.string().nullable().optional(),
    expiry_date: z.string().nullable().optional(),
  })
  .strict();

const eventBodySchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    category: z.enum([
      'technical',
      'coding',
      'hackathon',
      'workshop',
      'seminar',
      'sports',
      'nss',
      'academic',
      'other',
    ]),
    description: z.string().trim().min(5),
    venue: z.string().trim().min(2).max(200),
    start_date: z.string().min(10),
    end_date: z.string().nullable().optional(),
    registration_deadline: z.string().nullable().optional(),
    registration_url: z.string().url().nullable().optional().or(z.literal('')),
    organizer: z.string().trim().min(2).max(150).default('KLE BCA Gokak'),
    eligibility: z.string().trim().max(200).default('All BCA Students'),
    is_published: z.boolean().default(true),
    verification_status: verificationEnum.default('VERIFIED_OFFICIAL'),
    source_reference: z.string().trim().min(2).max(400).default('Admin Event Management'),
  })
  .strict();

const announcementBodySchema = z
  .object({
    title: z.string().trim().min(3).max(200),
    content: z.string().trim().min(5),
    category: z.enum([
      'general',
      'academic',
      'exam',
      'holiday',
      'placement',
      'scholarship',
      'urgent',
    ]),
    priority: z.enum(['normal', 'important', 'urgent']).default('normal'),
    is_published: z.boolean().default(true),
    verification_status: verificationEnum.default('VERIFIED_OFFICIAL'),
    source_reference: z.string().trim().min(2).max(400).default('Official Admin Notice'),
  })
  .strict();

const subjectBodySchema = z
  .object({
    semester_number: z.coerce.number().int().min(1).max(6),
    academic_year_id: z.string().uuid().optional(),
    subject_code: z.string().trim().min(2).max(40),
    subject_name: z.string().trim().min(2).max(160),
    subject_type: z.enum(['theory', 'practical', 'language', 'elective', 'project']).default('theory'),
    credits: z.coerce.number().int().min(1).max(12).default(4),
    ia_marks: z.coerce.number().int().min(0).max(100).default(20),
    exam_marks: z.coerce.number().int().min(0).max(100).default(80),
    units: z.array(z.string().trim()).default([]),
    course_outcomes: z.array(z.string().trim()).default([]),
    verification_status: verificationEnum.default('VERIFIED_OFFICIAL'),
    source_reference: z.string().trim().min(2).max(400).default('RCUB SEP Syllabus'),
  })
  .strict();

const resourceBodySchema = z
  .object({
    semester_number: z.coerce.number().int().min(1).max(6).nullable().optional(),
    resource_type: z.enum(['syllabus', 'question_paper', 'notes', 'lab_manual', 'reference']),
    title: z.string().trim().min(3).max(200),
    description: z.string().trim().min(3).max(500),
    external_url: z.string().url().nullable().optional().or(z.literal('')),
    verification_status: verificationEnum.default('VERIFIED_OFFICIAL'),
    source_reference: z.string().trim().min(2).max(400).default('Admin Academic Resource'),
  })
  .strict();

const facultyBodySchema = z
  .object({
    full_name: z.string().trim().min(2).max(150),
    designation: z.string().trim().min(2).max(120),
    qualification: z.string().trim().max(150).nullable().optional(),
    email: z.string().trim().email().nullable().optional().or(z.literal('')),
    phone: z.string().trim().max(30).nullable().optional(),
    special_roles: z.array(z.string().trim()).default([]),
    is_teaching: z.boolean().default(true),
    is_active: z.boolean().default(true),
    verification_status: verificationEnum.default('VERIFIED_OFFICIAL'),
    source_reference: z.string().trim().min(2).max(400).default('https://klebcagokak.com/index.php/faculty/'),
  })
  .strict();

const hostelPatchSchema = z
  .object({
    annual_fee_inr: z.coerce.number().min(0).optional(),
    estimated_capacity: z.string().trim().max(100).optional(),
    curfew_timings: z.string().trim().max(200).optional(),
    leave_policy: z.string().trim().max(600).optional(),
    warden_name: z.string().trim().max(150).nullable().optional(),
    warden_contact: z.string().trim().max(100).nullable().optional(),
    meal_timings: z.string().trim().max(250).nullable().optional(),
    verification_status: verificationEnum.optional(),
    source_reference: z.string().trim().max(400).optional(),
  })
  .strict();

const transportBodySchema = z
  .object({
    route_name: z.string().trim().min(2).max(150),
    area_covered: z.string().trim().min(2).max(200),
    morning_pickup_time: z.string().trim().min(2).max(60),
    afternoon_drop_time: z.string().trim().min(2).max(60),
    pickup_points: z.array(z.string().trim()).default([]),
    fee_info: z.string().trim().min(2).max(200),
    contact_info: z.string().trim().min(2).max(200),
    verification_status: verificationEnum.default('USER_REPORTED'),
    source_reference: z.string().trim().min(2).max(400).default('Admin Transport Update'),
  })
  .strict();

const collegeProfilePatchSchema = z
  .object({
    principal_name: z.string().trim().min(2).max(150).optional(),
    principal_qualification: z.string().trim().max(150).optional(),
    address: z.string().trim().min(5).max(300).optional(),
    website_url: z.string().url().optional(),
    verification_status: verificationEnum.optional(),
    source_type: sourceTypeEnum.optional(),
    source_reference: z.string().trim().max(400).optional(),
  })
  .strict();

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) +
    '-' +
    Date.now().toString(36)
  );
}

// 1. Overview & Analytics
adminRouter.get('/overview', async (req, res, next) => {
  try {
    const sb = req.auth!.supabase;
    const [
      { count: totalStudents },
      { count: pendingItems },
      { count: conflictingItems },
      { count: verifiedItems },
      { count: indexedDocuments },
      { count: publishedEvents },
      { data: recentLogs },
    ] = await Promise.all([
      sb.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
      sb
        .from('knowledge_items')
        .select('id', { count: 'exact', head: true })
        .in('verification_status', ['USER_REPORTED', 'PENDING_VERIFICATION']),
      sb
        .from('knowledge_items')
        .select('id', { count: 'exact', head: true })
        .eq('verification_status', 'CONFLICTING'),
      sb
        .from('knowledge_items')
        .select('id', { count: 'exact', head: true })
        .eq('verification_status', 'VERIFIED_OFFICIAL'),
      sb
        .from('documents')
        .select('id', { count: 'exact', head: true })
        .eq('processing_status', 'indexed'),
      sb.from('events').select('id', { count: 'exact', head: true }).eq('is_published', true),
      sb
        .from('admin_activity_logs')
        .select('id, action, entity_type, summary, created_at')
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    sendSuccess(res, {
      metrics: {
        totalStudents: totalStudents ?? 0,
        pendingVerification: pendingItems ?? 0,
        conflictingRecords: conflictingItems ?? 0,
        verifiedRecords: verifiedItems ?? 0,
        indexedDocuments: indexedDocuments ?? 0,
        publishedEvents: publishedEvents ?? 0,
      },
      recentActivity: recentLogs ?? [],
    });
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/analytics', async (req, res, next) => {
  try {
    const sb = req.auth!.supabase;
    const [
      { data: usageRows },
      { data: auditLogs },
      { count: conversationCount },
      { count: studyPlanCount },
    ] = await Promise.all([
      sb
        .from('ai_usage_logs')
        .select('feature, model_name, latency_ms, status, created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      sb
        .from('admin_activity_logs')
        .select('id, action, entity_type, summary, created_at')
        .order('created_at', { ascending: false })
        .limit(30),
      sb.from('conversations').select('id', { count: 'exact', head: true }),
      sb.from('study_plans').select('id', { count: 'exact', head: true }),
    ]);

    const byFeature: Record<string, { count: number; avgLatencyMs: number }> = {};
    const rows = usageRows ?? [];
    for (const r of rows) {
      if (!byFeature[r.feature]) {
        byFeature[r.feature] = { count: 0, avgLatencyMs: 0 };
      }
      const bucket = byFeature[r.feature]!;
      bucket.avgLatencyMs = Math.round(
        (bucket.avgLatencyMs * bucket.count + (r.latency_ms ?? 0)) / (bucket.count + 1)
      );
      bucket.count += 1;
    }

    sendSuccess(res, {
      summary: {
        totalAiRequests: rows.length,
        totalConversations: conversationCount ?? 0,
        totalStudyPlans: studyPlanCount ?? 0,
      },
      byFeature,
      recentUsage: rows.slice(0, 20),
      auditLogs: auditLogs ?? [],
    });
  } catch (error) {
    next(error);
  }
});

// 2. Student Management
adminRouter.get('/students', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    let query = req.auth!.supabase
      .from('profiles')
      .select(
        'id, email, full_name, role, usn, semester_number, division, phone, is_active, created_at'
      )
      .order('created_at', { ascending: false });

    if (search) {
      query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,usn.ilike.%${search}%`);
    }

    const { data, error } = await query;
    if (error) throw new AppError(500, 'STUDENTS_FETCH_FAILED', error.message);
    sendSuccess(res, { users: data ?? [] });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch(
  '/students/:id',
  validateRequest({ params: uuidParams, body: updateStudentSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params as { id: string };
      const updates = req.body as z.infer<typeof updateStudentSchema>;
      if (id === req.auth!.userId && updates.is_active === false) {
        throw new AppError(400, 'SELF_DEACTIVATION_BLOCKED', 'Admins cannot deactivate their own account.');
      }

      const { data: before } = await req.auth!.supabase
        .from('profiles')
        .select('role, is_active, semester_number, division')
        .eq('id', id)
        .single();

      const { data: updated, error } = await req.auth!.supabase
        .from('profiles')
        .update(updates)
        .eq('id', id)
        .select('id, email, full_name, role, usn, semester_number, division, is_active, updated_at')
        .single();

      if (error || !updated) {
        throw new AppError(404, 'USER_UPDATE_FAILED', error?.message ?? 'User not found.');
      }

      await req.auth!.supabase.from('admin_activity_logs').insert({
        admin_id: req.auth!.userId,
        action: updates.role ? 'ROLE_CHANGE' : 'UPDATE',
        entity_type: 'profiles',
        entity_id: id,
        summary: `Updated account ${updated.email} (${Object.keys(updates).join(', ')})`,
        before_state: before,
        after_state: updates,
      });

      sendSuccess(res, { user: updated });
    } catch (error) {
      next(error);
    }
  }
);

// 3. Verification Queue
adminRouter.get('/verification-queue', async (req, res, next) => {
  try {
    const { data, error } = await req.auth!.supabase
      .from('knowledge_items')
      .select('*')
      .order('last_updated_date', { ascending: false });

    if (error) throw new AppError(500, 'VERIFICATION_QUEUE_ERROR', error.message);
    sendSuccess(res, { items: data ?? [] });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch(
  '/verification/:id',
  validateRequest({ params: uuidParams, body: verifyKnowledgeSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params as { id: string };
      const body = req.body as z.infer<typeof verifyKnowledgeSchema>;

      const { data: before } = await req.auth!.supabase
        .from('knowledge_items')
        .select('*')
        .eq('id', id)
        .single();

      const { data: updated, error } = await req.auth!.supabase
        .from('knowledge_items')
        .update({
          ...body,
          last_updated_date: new Date().toISOString(),
          verified_by: req.auth!.userId,
          verified_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select('*')
        .single();

      if (error || !updated) {
        throw new AppError(404, 'VERIFICATION_UPDATE_FAILED', error?.message ?? 'Record not found.');
      }

      await req.auth!.supabase.from('admin_activity_logs').insert({
        admin_id: req.auth!.userId,
        action: 'VERIFY',
        entity_type: 'knowledge_items',
        entity_id: id,
        summary: `Marked "${updated.title}" as ${updated.verification_status}`,
        before_state: before,
        after_state: body,
      });

      sendSuccess(res, { item: updated });
    } catch (error) {
      next(error);
    }
  }
);

// 4. Events Management
adminRouter.get('/events', async (req, res, next) => {
  try {
    const { data, error } = await req.auth!.supabase
      .from('events')
      .select('*')
      .order('start_date', { ascending: false });
    if (error) throw new AppError(500, 'ADMIN_EVENTS_ERROR', error.message);
    sendSuccess(res, { events: data ?? [] });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/events', validateRequest({ body: eventBodySchema }), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof eventBodySchema>;
    const { data, error } = await req.auth!.supabase
      .from('events')
      .insert({
        ...body,
        registration_url: body.registration_url || null,
        slug: slugify(body.title),
        content: body.description,
        created_by: req.auth!.userId,
      })
      .select('*')
      .single();

    if (error || !data) throw new AppError(400, 'EVENT_CREATE_FAILED', error?.message ?? 'Failed to create event.');

    await req.auth!.supabase.from('admin_activity_logs').insert({
      admin_id: req.auth!.userId,
      action: 'CREATE',
      entity_type: 'events',
      entity_id: data.id,
      summary: `Created event "${data.title}" (published=${data.is_published})`,
      after_state: body,
    });

    sendSuccess(res, { event: data }, 201);
  } catch (error) {
    next(error);
  }
});

adminRouter.put(
  '/events/:id',
  validateRequest({ params: uuidParams, body: eventBodySchema.partial() }),
  async (req, res, next) => {
    try {
      const { id } = req.params as { id: string };
      const body = req.body as Partial<z.infer<typeof eventBodySchema>>;
      const payload: Record<string, unknown> = { ...body };
      if (body.description) payload.content = body.description;
      if (body.registration_url === '') payload.registration_url = null;

      const { data, error } = await req.auth!.supabase
        .from('events')
        .update(payload)
        .eq('id', id)
        .select('*')
        .single();

      if (error || !data) throw new AppError(404, 'EVENT_UPDATE_FAILED', error?.message ?? 'Event not found.');

      await req.auth!.supabase.from('admin_activity_logs').insert({
        admin_id: req.auth!.userId,
        action: 'UPDATE',
        entity_type: 'events',
        entity_id: id,
        summary: `Updated event "${data.title}"`,
        after_state: body,
      });

      sendSuccess(res, { event: data });
    } catch (error) {
      next(error);
    }
  }
);

adminRouter.delete('/events/:id', validateRequest({ params: uuidParams }), async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const { data, error } = await req.auth!.supabase
      .from('events')
      .delete()
      .eq('id', id)
      .select('id, title')
      .single();

    if (error || !data) throw new AppError(404, 'NOT_FOUND', 'Event not found.');

    await req.auth!.supabase.from('admin_activity_logs').insert({
      admin_id: req.auth!.userId,
      action: 'DELETE',
      entity_type: 'events',
      entity_id: id,
      summary: `Deleted event "${data.title}"`,
    });

    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
});

// 5. Announcements Management
adminRouter.get('/announcements', async (req, res, next) => {
  try {
    const { data, error } = await req.auth!.supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw new AppError(500, 'ADMIN_ANNOUNCEMENTS_ERROR', error.message);
    sendSuccess(res, { announcements: data ?? [] });
  } catch (error) {
    next(error);
  }
});

adminRouter.post(
  '/announcements',
  validateRequest({ body: announcementBodySchema }),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof announcementBodySchema>;
      const { data, error } = await req.auth!.supabase
        .from('announcements')
        .insert({
          ...body,
          published_at: body.is_published ? new Date().toISOString() : null,
          created_by: req.auth!.userId,
        })
        .select('*')
        .single();

      if (error || !data) throw new AppError(400, 'ANNOUNCEMENT_CREATE_FAILED', error?.message ?? 'Failed.');

      await req.auth!.supabase.from('admin_activity_logs').insert({
        admin_id: req.auth!.userId,
        action: 'CREATE',
        entity_type: 'announcements',
        entity_id: data.id,
        summary: `Published notice "${data.title}"`,
        after_state: body,
      });

      sendSuccess(res, { announcement: data }, 201);
    } catch (error) {
      next(error);
    }
  }
);

adminRouter.delete(
  '/announcements/:id',
  validateRequest({ params: uuidParams }),
  async (req, res, next) => {
    try {
      const { id } = req.params as { id: string };
      const { data, error } = await req.auth!.supabase
        .from('announcements')
        .delete()
        .eq('id', id)
        .select('id, title')
        .single();
      if (error || !data) throw new AppError(404, 'NOT_FOUND', 'Announcement not found.');
      sendSuccess(res, { deletedId: data.id });
    } catch (error) {
      next(error);
    }
  }
);

// 6. Syllabus Subjects & Academic Resources
adminRouter.post('/subjects', validateRequest({ body: subjectBodySchema }), async (req, res, next) => {
  try {
    const sb = req.auth!.supabase;
    const body = req.body as z.infer<typeof subjectBodySchema>;

    const [{ data: course }, { data: sem }] = await Promise.all([
      sb.from('courses').select('id').eq('code', 'BCA').limit(1).single(),
      sb.from('semesters').select('id, academic_year_id').eq('semester_number', body.semester_number).limit(1).single(),
    ]);

    if (!course || !sem) {
      throw new AppError(400, 'MISSING_ACADEMIC_HIERARCHY', 'BCA course or semester record missing.');
    }

    const { data, error } = await sb
      .from('subjects')
      .insert({
        course_id: course.id,
        semester_id: sem.id,
        academic_year_id: body.academic_year_id ?? sem.academic_year_id,
        subject_code: body.subject_code,
        subject_name: body.subject_name,
        subject_type: body.subject_type,
        credits: body.credits,
        ia_marks: body.ia_marks,
        exam_marks: body.exam_marks,
        units: body.units,
        course_outcomes: body.course_outcomes,
        title: `${body.subject_code} — ${body.subject_name}`,
        content: `BCA Semester ${body.semester_number} ${body.subject_type} subject: ${body.subject_name}.`,
        verification_status: body.verification_status,
        source_reference: body.source_reference,
      })
      .select('*')
      .single();

    if (error || !data) throw new AppError(400, 'SUBJECT_CREATE_FAILED', error?.message ?? 'Failed.');

    await sb.from('admin_activity_logs').insert({
      admin_id: req.auth!.userId,
      action: 'CREATE',
      entity_type: 'subjects',
      entity_id: data.id,
      summary: `Added subject ${data.subject_code} (${data.subject_name})`,
    });

    sendSuccess(res, { subject: data }, 201);
  } catch (error) {
    next(error);
  }
});

adminRouter.delete('/subjects/:id', validateRequest({ params: uuidParams }), async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const { data, error } = await req.auth!.supabase
      .from('subjects')
      .delete()
      .eq('id', id)
      .select('id')
      .single();
    if (error || !data) throw new AppError(404, 'NOT_FOUND', 'Subject not found.');
    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/resources', validateRequest({ body: resourceBodySchema }), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof resourceBodySchema>;
    const { data, error } = await req.auth!.supabase
      .from('academic_resources')
      .insert({
        ...body,
        external_url: body.external_url || null,
        uploaded_by: req.auth!.userId,
        content: body.description,
      })
      .select('*')
      .single();

    if (error || !data) throw new AppError(400, 'RESOURCE_CREATE_FAILED', error?.message ?? 'Failed.');
    sendSuccess(res, { resource: data }, 201);
  } catch (error) {
    next(error);
  }
});

adminRouter.delete('/resources/:id', validateRequest({ params: uuidParams }), async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const { data, error } = await req.auth!.supabase
      .from('academic_resources')
      .delete()
      .eq('id', id)
      .select('id')
      .single();
    if (error || !data) throw new AppError(404, 'NOT_FOUND', 'Resource not found.');
    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
});

// 7. Faculty Management
adminRouter.get('/faculty', async (req, res, next) => {
  try {
    const { data, error } = await req.auth!.supabase
      .from('faculty')
      .select('*')
      .order('is_teaching', { ascending: false });
    if (error) throw new AppError(500, 'FACULTY_FETCH_ERROR', error.message);
    sendSuccess(res, { faculty: data ?? [] });
  } catch (error) {
    next(error);
  }
});

adminRouter.post('/faculty', validateRequest({ body: facultyBodySchema }), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof facultyBodySchema>;
    const { data: dept } = await req.auth!.supabase
      .from('departments')
      .select('id')
      .eq('code', 'BCA')
      .limit(1)
      .maybeSingle();

    const { data, error } = await req.auth!.supabase
      .from('faculty')
      .insert({
        ...body,
        email: body.email || null,
        department_id: dept?.id ?? null,
        title: `${body.full_name} — ${body.designation}`,
        content: `${body.full_name} (${body.qualification ?? ''}), ${body.designation}`,
      })
      .select('*')
      .single();

    if (error || !data) throw new AppError(400, 'FACULTY_CREATE_FAILED', error?.message ?? 'Failed.');
    sendSuccess(res, { member: data }, 201);
  } catch (error) {
    next(error);
  }
});

adminRouter.delete('/faculty/:id', validateRequest({ params: uuidParams }), async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const { data, error } = await req.auth!.supabase
      .from('faculty')
      .delete()
      .eq('id', id)
      .select('id')
      .single();
    if (error || !data) throw new AppError(404, 'NOT_FOUND', 'Faculty member not found.');
    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
});

// 8. College Profile, Hostel & Transport Management
adminRouter.put(
  '/college-profile/:id',
  validateRequest({ params: uuidParams, body: collegeProfilePatchSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params as { id: string };
      const body = req.body as z.infer<typeof collegeProfilePatchSchema>;
      const { data, error } = await req.auth!.supabase
        .from('college_profile')
        .update({ ...body, last_updated_date: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single();
      if (error || !data) throw new AppError(404, 'UPDATE_FAILED', error?.message ?? 'Profile not found.');

      await req.auth!.supabase.from('admin_activity_logs').insert({
        admin_id: req.auth!.userId,
        action: 'UPDATE',
        entity_type: 'college_profile',
        entity_id: id,
        summary: 'Updated official college profile',
        after_state: body,
      });

      sendSuccess(res, { collegeProfile: data });
    } catch (error) {
      next(error);
    }
  }
);

adminRouter.put(
  '/hostel/:id',
  validateRequest({ params: uuidParams, body: hostelPatchSchema }),
  async (req, res, next) => {
    try {
      const { id } = req.params as { id: string };
      const body = req.body as z.infer<typeof hostelPatchSchema>;
      const { data, error } = await req.auth!.supabase
        .from('hostel_information')
        .update({ ...body, last_updated_date: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single();
      if (error || !data) throw new AppError(404, 'UPDATE_FAILED', error?.message ?? 'Hostel record not found.');

      await req.auth!.supabase.from('admin_activity_logs').insert({
        admin_id: req.auth!.userId,
        action: 'UPDATE',
        entity_type: 'hostel_information',
        entity_id: id,
        summary: `Updated hostel information (${data.verification_status})`,
        after_state: body,
      });

      sendSuccess(res, { hostel: data });
    } catch (error) {
      next(error);
    }
  }
);

adminRouter.post(
  '/transport',
  validateRequest({ body: transportBodySchema }),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof transportBodySchema>;
      const { data, error } = await req.auth!.supabase
        .from('transport_routes')
        .insert({
          ...body,
          title: body.route_name,
          content: `${body.route_name}: ${body.morning_pickup_time} pickup, ${body.afternoon_drop_time} drop (${body.area_covered}).`,
        })
        .select('*')
        .single();
      if (error || !data) throw new AppError(400, 'TRANSPORT_CREATE_FAILED', error?.message ?? 'Failed.');
      sendSuccess(res, { route: data }, 201);
    } catch (error) {
      next(error);
    }
  }
);

adminRouter.delete('/transport/:id', validateRequest({ params: uuidParams }), async (req, res, next) => {
  try {
    const { id } = req.params as { id: string };
    const { data, error } = await req.auth!.supabase
      .from('transport_routes')
      .delete()
      .eq('id', id)
      .select('id')
      .single();
    if (error || !data) throw new AppError(404, 'NOT_FOUND', 'Route not found.');
    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
});
