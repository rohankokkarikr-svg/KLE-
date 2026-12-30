import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import { searchCollegeKnowledge } from '../rag/retriever.js';
import { AppError, sendSuccess } from '../utils/http.js';

export const knowledgeRouter = Router();

const searchSchema = z
  .object({
    query: z.string().trim().min(2).max(1000),
    category: z.string().trim().optional(),
    includeUnverified: z.boolean().optional(),
    includeOutdated: z.boolean().optional(),
    topK: z.coerce.number().int().min(1).max(20).optional(),
  })
  .strict();

const createKnowledgeItemSchema = z
  .object({
    category: z.string().trim().min(2).max(60),
    title: z.string().trim().min(3).max(200),
    content: z.string().trim().min(5),
    tags: z.array(z.string().trim()).default([]),
    source_type: z.enum([
      'OFFICIAL_DOCUMENT',
      'OFFICIAL_WEBSITE',
      'UNIVERSITY_SYLLABUS',
      'ADMIN_ENTRY',
      'USER_REPORTED',
      'EXTERNAL_REFERENCE',
    ]),
    source_reference: z.string().trim().min(2).max(400),
    verification_status: z.enum([
      'VERIFIED_OFFICIAL',
      'USER_REPORTED',
      'PENDING_VERIFICATION',
      'CONFLICTING',
      'OUTDATED',
      'ARCHIVED',
    ]),
    effective_date: z.string().nullable().optional(),
    expiry_date: z.string().nullable().optional(),
    conflict_note: z.string().nullable().optional(),
  })
  .strict();

knowledgeRouter.use(requireAuth);

knowledgeRouter.post(
  '/search',
  aiRateLimiter,
  validateRequest({ body: searchSchema }),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const body = req.body as z.infer<typeof searchSchema>;
      const includeOutdated = auth.profile.role === 'admin' ? (body.includeOutdated ?? false) : false;

      const result = await searchCollegeKnowledge(auth.supabase, body.query, {
        category: body.category,
        includeUnverified: body.includeUnverified,
        includeOutdated,
        topK: body.topK,
      });

      sendSuccess(res, {
        chunks: result.chunks,
        knowledgeItems: result.knowledgeItems,
        citations: result.citations,
        noReliableAnswer: result.noReliableAnswer,
        fallbackMessage: result.noReliableAnswer ? result.fallbackMessage : null,
      });
    } catch (error) {
      next(error);
    }
  }
);

knowledgeRouter.get('/items', async (req, res, next) => {
  try {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;

    let query = req.auth!.supabase
      .from('knowledge_items')
      .select('*')
      .eq('is_active', true)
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

knowledgeRouter.post(
  '/items',
  requireRole('admin'),
  validateRequest({ body: createKnowledgeItemSchema }),
  async (req, res, next) => {
    try {
      const auth = req.auth!;
      const body = req.body as z.infer<typeof createKnowledgeItemSchema>;

      const { data, error } = await auth.supabase
        .from('knowledge_items')
        .insert({
          ...body,
          verified_by: body.verification_status === 'VERIFIED_OFFICIAL' ? auth.userId : null,
          verified_at:
            body.verification_status === 'VERIFIED_OFFICIAL' ? new Date().toISOString() : null,
        })
        .select('*')
        .single();

      if (error || !data) {
        throw new AppError(400, 'KNOWLEDGE_CREATE_FAILED', error?.message ?? 'Failed to add knowledge item.');
      }

      await auth.supabase.from('admin_activity_logs').insert({
        admin_id: auth.userId,
        action: 'CREATE',
        entity_type: 'knowledge_items',
        entity_id: data.id,
        summary: `Added knowledge record "${data.title}" (${data.verification_status})`,
        after_state: body,
      });

      sendSuccess(res, { item: data }, 201);
    } catch (error) {
      next(error);
    }
  }
);
