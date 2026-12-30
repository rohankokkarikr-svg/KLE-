import { Router } from 'express';
import { env } from '../config/env.js';
import { getSupabasePublicClient } from '../config/supabase.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError, sendSuccess } from '../utils/http.js';

export const collegeRouter = Router();

collegeRouter.get('/', async (_req, res, next) => {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
    }

    const supabase = getSupabasePublicClient();
    const [{ data: profile, error: profErr }, { data: courses, error: courseErr }] = await Promise.all([
      supabase.from('college_profile').select('*').limit(1).maybeSingle(),
      supabase.from('courses').select('*').eq('is_active', true),
    ]);

    if (profErr) {
      throw new AppError(500, 'COLLEGE_PROFILE_ERROR', profErr.message);
    }
    if (courseErr) {
      throw new AppError(500, 'COURSES_FETCH_ERROR', courseErr.message);
    }

    sendSuccess(res, {
      collegeProfile: profile,
      courses: courses ?? [],
    });
  } catch (error) {
    next(error);
  }
});

collegeRouter.get('/knowledge', requireAuth, async (req, res, next) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;

    let query = req.auth!.supabase
      .from('knowledge_items')
      .select(
        'id, category, title, content, tags, source_type, source_reference, verification_status, date_collected, last_updated_date, effective_date, expiry_date, conflict_note'
      )
      .eq('is_active', true)
      .order('verification_status', { ascending: true })
      .order('last_updated_date', { ascending: false });

    if (category) query = query.eq('category', category);
    if (status) query = query.eq('verification_status', status);

    const { data, error } = await query;
    if (error) {
      throw new AppError(500, 'KNOWLEDGE_FETCH_FAILED', error.message);
    }

    sendSuccess(res, { items: data ?? [] });
  } catch (error) {
    next(error);
  }
});

collegeRouter.get('/rules', requireAuth, async (req, res, next) => {
  try {
    const sb = req.auth!.supabase;
    const [{ data: rulesItems, error }, { data: attendance }, { data: collegeRules }] =
      await Promise.all([
        sb
          .from('knowledge_items')
          .select('*')
          .eq('is_active', true)
          .in('category', ['attendance', 'dress_code', 'library', 'student_support'])
          .order('last_updated_date', { ascending: false }),
        sb.from('attendance_policies').select('*'),
        sb.from('college_rules').select('*'),
      ]);

    if (error) {
      throw new AppError(500, 'RULES_FETCH_FAILED', error.message);
    }

    sendSuccess(res, {
      rules: rulesItems ?? [],
      attendancePolicies: attendance ?? [],
      collegeRules: collegeRules ?? [],
    });
  } catch (error) {
    next(error);
  }
});

collegeRouter.get('/facilities', requireAuth, async (req, res, next) => {
  try {
    const sb = req.auth!.supabase;
    const [
      { data: facilities, error: facErr },
      { data: hostel },
      { data: transport },
      { data: sports },
      { data: knowledgeFacilities },
    ] = await Promise.all([
      sb.from('facilities').select('*').order('name', { ascending: true }),
      sb.from('hostel_information').select('*'),
      sb.from('transport_routes').select('*').eq('is_active', true),
      sb.from('sports_facilities').select('*').order('sport_name', { ascending: true }),
      sb
        .from('knowledge_items')
        .select('*')
        .eq('is_active', true)
        .in('category', ['hostel', 'transport', 'infrastructure', 'canteen', 'library', 'student_support']),
    ]);

    if (facErr) {
      throw new AppError(500, 'FACILITIES_FETCH_FAILED', facErr.message);
    }

    sendSuccess(res, {
      facilities: facilities ?? [],
      hostelInformation: hostel ?? [],
      transportRoutes: transport ?? [],
      sportsFacilities: sports ?? [],
      knowledgeFacilities: knowledgeFacilities ?? [],
    });
  } catch (error) {
    next(error);
  }
});

collegeRouter.get('/academic-information', requireAuth, async (req, res, next) => {
  try {
    const sb = req.auth!.supabase;
    const semesterFilter = req.query.semester ? Number(req.query.semester) : undefined;
    const yearFilter = typeof req.query.academic_year_id === 'string' ? req.query.academic_year_id : undefined;

    let subjectsQuery = sb
      .from('subjects')
      .select('*, semesters!inner(semester_number, title)')
      .eq('is_active', true)
      .order('subject_code', { ascending: true });

    if (semesterFilter && semesterFilter >= 1 && semesterFilter <= 6) {
      subjectsQuery = subjectsQuery.eq('semesters.semester_number', semesterFilter);
    }
    if (yearFilter) {
      subjectsQuery = subjectsQuery.eq('academic_year_id', yearFilter);
    }

    const [
      { data: academicYears },
      { data: semesters },
      { data: subjects },
      { data: faculty },
      { data: calendars },
      { data: examinations },
      { data: resources },
    ] = await Promise.all([
      sb.from('academic_years').select('*').order('start_date', { ascending: false }),
      sb.from('semesters').select('*').order('semester_number', { ascending: true }),
      subjectsQuery,
      sb.from('faculty').select('*').eq('is_active', true).order('is_teaching', { ascending: false }),
      sb.from('academic_calendars').select('*').eq('is_published', true).order('start_date', { ascending: true }),
      sb.from('examinations').select('*').eq('is_published', true).order('exam_date', { ascending: true }),
      sb.from('academic_resources').select('*').eq('is_published', true).order('created_at', { ascending: false }),
    ]);

    sendSuccess(res, {
      academicYears: academicYears ?? [],
      semesters: semesters ?? [],
      subjects: subjects ?? [],
      faculty: faculty ?? [],
      academicCalendars: calendars ?? [],
      examinations: examinations ?? [],
      resources: resources ?? [],
    });
  } catch (error) {
    next(error);
  }
});
