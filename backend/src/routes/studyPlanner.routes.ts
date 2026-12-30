import { Router } from 'express';
import { z } from 'zod';
import {
  addStudyTask,
  deleteStudyPlan,
  deleteStudyTask,
  generateStudyPlan,
  getStudyPlanById,
  getTodayTasks,
  listStudyPlans,
  updateOrRegenerateStudyPlan,
  updateStudyTask,
} from '../controllers/studyPlanner.controller.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { aiRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import { StudyPlanInputSchema } from '../services/studyPlanner.service.js';

export const studyPlannerRouter = Router();

const idParam = z.object({ id: z.string().uuid() });
const taskIdParam = z.object({ taskId: z.string().uuid() });
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const updatePlanSchema = z
  .object({
    plan_title: z.string().trim().min(3).max(160).optional(),
    status: z.enum(['active', 'completed', 'archived']).optional(),
    regenerate: z.boolean().optional(),
    daily_available_hours: z.coerce.number().min(0.5).max(14).optional(),
    preferred_study_time: z.enum(['morning', 'afternoon', 'evening', 'night']).optional(),
    difficult_subjects: z.array(z.string().trim().min(1)).max(12).optional(),
    examination_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    duration_days: z.coerce.number().int().min(1).max(30).optional(),
  })
  .strict();

const createTaskSchema = z
  .object({
    day_number: z.coerce.number().int().min(1).max(60),
    day_label: z.string().trim().min(2).max(30),
    subject_name: z.string().trim().min(1).max(120),
    start_time: z.string().regex(timeRegex),
    end_time: z.string().regex(timeRegex),
    topic: z.string().trim().min(2).max(200),
    activity: z.string().trim().min(2).max(300),
    task_type: z.enum(['concept', 'revision', 'mock_exam', 'practice']).default('revision'),
    priority: z.enum(['High', 'Medium', 'Low']).default('Medium'),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

const updateTaskSchema = z
  .object({
    completed: z.boolean().optional(),
    subject_name: z.string().trim().min(1).max(120).optional(),
    start_time: z.string().regex(timeRegex).optional(),
    end_time: z.string().regex(timeRegex).optional(),
    topic: z.string().trim().min(2).max(200).optional(),
    activity: z.string().trim().min(2).max(300).optional(),
    task_type: z.enum(['concept', 'revision', 'mock_exam', 'practice']).optional(),
    priority: z.enum(['High', 'Medium', 'Low']).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

studyPlannerRouter.use(requireAuth, requireRole('student', 'admin', 'faculty'));

studyPlannerRouter.post(
  '/generate',
  aiRateLimiter,
  validateRequest({ body: StudyPlanInputSchema }),
  generateStudyPlan
);
studyPlannerRouter.get('/', listStudyPlans);
studyPlannerRouter.get('/today/tasks', getTodayTasks);
studyPlannerRouter.get('/:id', validateRequest({ params: idParam }), getStudyPlanById);
studyPlannerRouter.put(
  '/:id',
  aiRateLimiter,
  validateRequest({ params: idParam, body: updatePlanSchema }),
  updateOrRegenerateStudyPlan
);
studyPlannerRouter.delete('/:id', validateRequest({ params: idParam }), deleteStudyPlan);

studyPlannerRouter.post(
  '/:id/tasks',
  validateRequest({ params: idParam, body: createTaskSchema }),
  addStudyTask
);
studyPlannerRouter.patch(
  '/tasks/:taskId',
  validateRequest({ params: taskIdParam, body: updateTaskSchema }),
  updateStudyTask
);
studyPlannerRouter.delete(
  '/tasks/:taskId',
  validateRequest({ params: taskIdParam }),
  deleteStudyTask
);
