import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getSupabasePublicClient } from '../config/supabase.js';
import { validateRequest } from '../middleware/validate.js';
import { AppError, sendSuccess } from '../utils/http.js';

export const eventsRouter = Router();

const uuidParam = z.object({ id: z.string().uuid() });

eventsRouter.get('/', async (req, res, next) => {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
    }

    const supabase = getSupabasePublicClient();
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;
    const upcomingOnly = req.query.upcoming === 'true';

    let query = supabase
      .from('events')
      .select(
        'id, title, slug, category, description, venue, start_date, end_date, registration_deadline, registration_url, organizer, eligibility, verification_status, source_reference, created_at'
      )
      .eq('is_published', true)
      .order('start_date', { ascending: true });

    if (category && category !== 'all') {
      query = query.eq('category', category);
    }
    if (upcomingOnly) {
      query = query.gte('start_date', new Date().toISOString());
    }
    if (search) {
      const q = search.replace(/[%_,]/g, ' ');
      query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,venue.ilike.%${q}%`);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(500, 'EVENTS_FETCH_FAILED', error.message);
    }

    sendSuccess(res, { events: data ?? [] });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/upcoming', async (_req, res, next) => {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
    }

    const supabase = getSupabasePublicClient();
    const { data, error } = await supabase
      .from('events')
      .select(
        'id, title, slug, category, description, venue, start_date, end_date, registration_deadline, registration_url, organizer, eligibility, verification_status, source_reference'
      )
      .eq('is_published', true)
      .gte('start_date', new Date().toISOString())
      .order('start_date', { ascending: true })
      .limit(12);

    if (error) {
      throw new AppError(500, 'UPCOMING_EVENTS_FAILED', error.message);
    }

    sendSuccess(res, { events: data ?? [] });
  } catch (error) {
    next(error);
  }
});

eventsRouter.get('/:id', validateRequest({ params: uuidParam }), async (req, res, next) => {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
    }

    const { id } = req.params as { id: string };
    const supabase = getSupabasePublicClient();

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('id', id)
      .eq('is_published', true)
      .single();

    if (error || !data) {
      throw new AppError(404, 'NOT_FOUND', 'Published event not found.');
    }

    sendSuccess(res, { event: data });
  } catch (error) {
    next(error);
  }
});
