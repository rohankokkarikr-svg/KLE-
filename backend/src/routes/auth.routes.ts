import { Router } from 'express';
import { z } from 'zod';
import {
  forgotPassword,
  getMe,
  login,
  logout,
  register,
  updateMyProfile,
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';

export const authRouter = Router();

const registerSchema = z
  .object({
    email: z.string().trim().email(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password is too long'),
    full_name: z.string().trim().min(2).max(120),
    semester_number: z.coerce.number().int().min(1).max(6).default(1),
    division: z.enum(['A', 'B', 'C']).default('A'),
    usn: z.string().trim().max(32).optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().email(),
    password: z.string().min(1),
  })
  .strict();

const forgotPasswordSchema = z
  .object({
    email: z.string().trim().email(),
  })
  .strict();

// Strictly disallow role / is_active / id overrides
const updateProfileSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    semester_number: z.coerce.number().int().min(1).max(6).optional(),
    division: z.enum(['A', 'B', 'C']).optional(),
    usn: z.string().trim().max(32).nullable().optional(),
    phone: z.string().trim().max(20).nullable().optional(),
    preferred_study_time: z.enum(['morning', 'afternoon', 'evening', 'night']).optional(),
  })
  .strict();

authRouter.post('/register', authRateLimiter, validateRequest({ body: registerSchema }), register);
authRouter.post('/login', authRateLimiter, validateRequest({ body: loginSchema }), login);
authRouter.post(
  '/forgot-password',
  authRateLimiter,
  validateRequest({ body: forgotPasswordSchema }),
  forgotPassword
);
authRouter.post('/logout', requireAuth, logout);
authRouter.get('/me', requireAuth, getMe);
authRouter.put('/profile', requireAuth, validateRequest({ body: updateProfileSchema }), updateMyProfile);
