import { Router } from 'express';
import { env } from '../config/env.js';
import { getSupabasePublicClient } from '../config/supabase.js';
import { AppError, sendSuccess } from '../utils/http.js';

export const announcementsRouter = Router();

announcementsRouter.get('/', async (req, res, next) => {
  try {
    if (!env.isSupabaseConfigured) {
      throw new AppError(503, 'SUPABASE_NOT_CONFIGURED', 'Supabase is not configured.');
    }

    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const supabase = getSupabasePublicClient();

    let query = supabase
      .from('announcements')
      .select(
        'id, title, content, category, priority, attachment_url, published_at, verification_status, source_reference'
      )
      .eq('is_published', true)
      .order('published_at', { ascending: false });

    if (category && category !== 'all') {
      query = query.eq('category', category);
    }

    const { data, error } = await query;
    if (error) {
      throw new AppError(500, 'ANNOUNCEMENTS_FETCH_FAILED', error.message);
    }

    sendSuccess(res, { announcements: data ?? [] });
  } catch (error) {
    next(error);
  }
});
