import { Router } from 'express';
import { z } from 'zod';
import {
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  regenerateLastResponse,
  streamChat,
  updateConversation,
} from '../controllers/chat.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';

export const chatRouter = Router();

const uuidParamSchema = z.object({ id: z.string().uuid() });

const streamSchema = z
  .object({
    conversationId: z.string().uuid().nullable().optional(),
    message: z.string().trim().min(1, 'Message cannot be empty').max(4000),
  })
  .strict();

const createConversationSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

const updateConversationSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    is_archived: z.boolean().optional(),
  })
  .strict();

// All chat routes require authentication and student/admin/faculty role
chatRouter.use(requireAuth, requireRole('student', 'admin', 'faculty'));

chatRouter.post('/stream', aiRateLimiter, validateRequest({ body: streamSchema }), streamChat);
chatRouter.get('/conversations', listConversations);
chatRouter.post('/conversations', validateRequest({ body: createConversationSchema }), createConversation);
chatRouter.get('/conversations/:id', validateRequest({ params: uuidParamSchema }), getConversation);
chatRouter.patch(
  '/conversations/:id',
  validateRequest({ params: uuidParamSchema, body: updateConversationSchema }),
  updateConversation
);
chatRouter.delete('/conversations/:id', validateRequest({ params: uuidParamSchema }), deleteConversation);
chatRouter.post(
  '/conversations/:id/regenerate',
  aiRateLimiter,
  validateRequest({ params: uuidParamSchema }),
  regenerateLastResponse
);
