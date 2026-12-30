import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import {
  generateStructuredStudyPlan,
  StudyPlanInputSchema,
  type GeneratedStudyPlan,
  type StudyPlanInput,
} from '../services/studyPlanner.service.js';
import { AppError, sendSuccess } from '../utils/http.js';

interface StudyPlanRow {
  id: string;
  user_id: string;
  plan_title: string;
  course_name: string;
  semester_number: number;
  target_exam_date: string;
  duration_days: number;
  daily_available_hours: number;
  preferred_study_time: 'morning' | 'afternoon' | 'evening' | 'night';
  subjects: string[];
  difficult_subjects: string[];
  status: 'active' | 'completed' | 'archived';
  created_at: string;
  updated_at: string;
}

interface StudyTaskRow {
  id: string;
  study_plan_id: string;
  user_id: string;
  day_number: number;
  day_label: string;
  task_date: string | null;
  subject_name: string;
  start_time: string;
  end_time: string;
  topic: string;
  activity: string;
  task_type: 'concept' | 'revision' | 'mock_exam' | 'practice';
  priority: 'High' | 'Medium' | 'Low';
  completed: boolean;
  completed_at: string | null;
  notes: string | null;
  sort_order: number;
}

function addDaysIso(baseDateIso: string, offsetDays: number): string {
  const [y, m, d] = baseDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function computeProgress(tasks: Pick<StudyTaskRow, 'completed' | 'subject_name'>[]) {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  return { totalTasks, completedTasks, progressPercent };
}

function flattenGeneratedTasks(
  planId: string,
  userId: string,
  generated: GeneratedStudyPlan,
  startDateIso: string
) {
  const rows: Array<Record<string, unknown>> = [];
  let sortOrder = 0;

  for (const dayEntry of generated.schedule) {
    const taskDate = addDaysIso(startDateIso, Math.max(0, dayEntry.day_number - 1));
    for (const task of dayEntry.tasks) {
      rows.push({
        study_plan_id: planId,
        user_id: userId,
        day_number: dayEntry.day_number,
        day_label: dayEntry.day,
        task_date: taskDate,
        subject_name: task.subject,
        start_time: task.start_time,
        end_time: task.end_time,
        topic: task.topic,
        activity: task.activity,
        task_type: task.task_type,
        priority: task.priority,
        completed: false,
        sort_order: sortOrder++,
      });
    }
  }

  return rows;
}

export async function generateStudyPlan(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const input = req.body as StudyPlanInput;

    const { plan: generated, latencyMs, modelUsed } = await generateStructuredStudyPlan(input);
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const { data: insertedPlan, error: planErr } = await auth.supabase
      .from('study_plans')
      .insert({
        user_id: auth.userId,
        plan_title: generated.plan_title,
        course_name: input.course,
        semester_number: input.semester,
        target_exam_date: input.examination_date,
        duration_days: generated.duration_days,
        daily_available_hours: input.daily_available_hours,
        preferred_study_time: input.preferred_study_time,
        subjects: generated.subjects,
        difficult_subjects: input.difficult_subjects,
        ai_raw_metadata: {
          model: modelUsed,
          include_revision_sessions: input.include_revision_sessions,
          include_mock_exams: input.include_mock_exams,
        },
        status: 'active',
      })
      .select('*')
      .single<StudyPlanRow>();

    if (planErr || !insertedPlan) {
      throw new AppError(500, 'STUDY_PLAN_SAVE_FAILED', planErr?.message ?? 'Unable to save study plan.');
    }

    const taskPayloads = flattenGeneratedTasks(insertedPlan.id, auth.userId, generated, todayIso);
    const { data: insertedTasks, error: tasksErr } = await auth.supabase
      .from('study_tasks')
      .insert(taskPayloads)
      .select('*')
      .order('day_number', { ascending: true })
      .order('sort_order', { ascending: true })
      .returns<StudyTaskRow[]>();

    if (tasksErr) {
      await auth.supabase.from('study_plans').delete().eq('id', insertedPlan.id);
      throw new AppError(500, 'STUDY_TASKS_SAVE_FAILED', tasksErr.message);
    }

    await auth.supabase.from('ai_usage_logs').insert({
      user_id: auth.userId,
      feature: 'study_planner',
      model_name: modelUsed,
      latency_ms: latencyMs,
      status: 'success',
    });

    const tasks = insertedTasks ?? [];
    sendSuccess(
      res,
      {
        plan: insertedPlan,
        tasks,
        progress: computeProgress(tasks),
      },
      201
    );
  } catch (error) {
    next(error);
  }
}

export async function listStudyPlans(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { data: plans, error: plansErr } = await auth.supabase
      .from('study_plans')
      .select('*')
      .eq('user_id', auth.userId)
      .order('created_at', { ascending: false })
      .returns<StudyPlanRow[]>();

    if (plansErr) {
      throw new AppError(500, 'STUDY_PLANS_FETCH_FAILED', plansErr.message);
    }

    const planIds = (plans ?? []).map((p) => p.id);
    let tasks: Pick<StudyTaskRow, 'study_plan_id' | 'completed' | 'subject_name'>[] = [];
    if (planIds.length > 0) {
      const { data: taskRows } = await auth.supabase
        .from('study_tasks')
        .select('study_plan_id, completed, subject_name')
        .in('study_plan_id', planIds)
        .eq('user_id', auth.userId);
      tasks = taskRows ?? [];
    }

    const enriched = (plans ?? []).map((plan) => {
      const planTasks = tasks.filter((t) => t.study_plan_id === plan.id);
      return {
        ...plan,
        progress: computeProgress(planTasks),
      };
    });

    sendSuccess(res, { plans: enriched });
  } catch (error) {
    next(error);
  }
}

export async function getTodayTasks(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const { data: todayRows, error } = await auth.supabase
      .from('study_tasks')
      .select('*, study_plans!inner(plan_title, status)')
      .eq('user_id', auth.userId)
      .eq('task_date', todayIso)
      .order('start_time', { ascending: true });

    if (error) {
      throw new AppError(500, 'TODAY_TASKS_FETCH_FAILED', error.message);
    }

    const { data: allRows } = await auth.supabase
      .from('study_tasks')
      .select('completed, subject_name')
      .eq('user_id', auth.userId);

    sendSuccess(res, {
      date: todayIso,
      todayTasks: todayRows ?? [],
      overallProgress: computeProgress(allRows ?? []),
    });
  } catch (error) {
    next(error);
  }
}

export async function getStudyPlanById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const { data: plan, error: planErr } = await auth.supabase
      .from('study_plans')
      .select('*')
      .eq('id', id)
      .eq('user_id', auth.userId)
      .single<StudyPlanRow>();

    if (planErr || !plan) {
      throw new AppError(404, 'NOT_FOUND', 'Study plan not found.');
    }

    const { data: tasks, error: tasksErr } = await auth.supabase
      .from('study_tasks')
      .select('*')
      .eq('study_plan_id', id)
      .eq('user_id', auth.userId)
      .order('day_number', { ascending: true })
      .order('sort_order', { ascending: true })
      .returns<StudyTaskRow[]>();

    if (tasksErr) {
      throw new AppError(500, 'STUDY_TASKS_FETCH_FAILED', tasksErr.message);
    }

    const safeTasks = tasks ?? [];
    sendSuccess(res, {
      plan,
      tasks: safeTasks,
      progress: computeProgress(safeTasks),
    });
  } catch (error) {
    next(error);
  }
}

export async function updateOrRegenerateStudyPlan(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const body = req.body as {
      plan_title?: string;
      status?: 'active' | 'completed' | 'archived';
      regenerate?: boolean;
      daily_available_hours?: number;
      preferred_study_time?: 'morning' | 'afternoon' | 'evening' | 'night';
      difficult_subjects?: string[];
      examination_date?: string;
      duration_days?: number;
    };

    const { data: existing, error: fetchErr } = await auth.supabase
      .from('study_plans')
      .select('*')
      .eq('id', id)
      .eq('user_id', auth.userId)
      .single<StudyPlanRow>();

    if (fetchErr || !existing) {
      throw new AppError(404, 'NOT_FOUND', 'Study plan not found.');
    }

    if (body.regenerate) {
      const regenInput = StudyPlanInputSchema.parse({
        course: existing.course_name,
        semester: existing.semester_number,
        subjects: existing.subjects,
        examination_date: body.examination_date ?? existing.target_exam_date,
        daily_available_hours: body.daily_available_hours ?? Number(existing.daily_available_hours),
        difficult_subjects: body.difficult_subjects ?? existing.difficult_subjects,
        preferred_study_time: body.preferred_study_time ?? existing.preferred_study_time,
        duration_days: body.duration_days ?? existing.duration_days,
        include_revision_sessions: true,
        include_mock_exams: true,
      });

      const { plan: generated } = await generateStructuredStudyPlan(regenInput);
      const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

      const { data: updatedPlan, error: updErr } = await auth.supabase
        .from('study_plans')
        .update({
          plan_title: body.plan_title ?? generated.plan_title,
          target_exam_date: regenInput.examination_date,
          duration_days: generated.duration_days,
          daily_available_hours: regenInput.daily_available_hours,
          preferred_study_time: regenInput.preferred_study_time,
          difficult_subjects: regenInput.difficult_subjects,
          status: 'active',
        })
        .eq('id', id)
        .eq('user_id', auth.userId)
        .select('*')
        .single<StudyPlanRow>();

      if (updErr || !updatedPlan) {
        throw new AppError(500, 'STUDY_PLAN_UPDATE_FAILED', updErr?.message ?? 'Update failed.');
      }

      await auth.supabase
        .from('study_tasks')
        .delete()
        .eq('study_plan_id', id)
        .eq('user_id', auth.userId);

      const newPayloads = flattenGeneratedTasks(id, auth.userId, generated, todayIso);
      const { data: newTasks } = await auth.supabase
        .from('study_tasks')
        .insert(newPayloads)
        .select('*')
        .order('day_number', { ascending: true })
        .order('sort_order', { ascending: true })
        .returns<StudyTaskRow[]>();

      const safeTasks = newTasks ?? [];
      sendSuccess(res, {
        plan: updatedPlan,
        tasks: safeTasks,
        progress: computeProgress(safeTasks),
      });
      return;
    }

    const patchFields: Record<string, unknown> = {};
    if (body.plan_title !== undefined) patchFields.plan_title = body.plan_title;
    if (body.status !== undefined) patchFields.status = body.status;

    const { data: updated, error: patchErr } = await auth.supabase
      .from('study_plans')
      .update(patchFields)
      .eq('id', id)
      .eq('user_id', auth.userId)
      .select('*')
      .single<StudyPlanRow>();

    if (patchErr || !updated) {
      throw new AppError(400, 'STUDY_PLAN_UPDATE_FAILED', patchErr?.message ?? 'Unable to update plan.');
    }

    sendSuccess(res, { plan: updated });
  } catch (error) {
    next(error);
  }
}

export async function deleteStudyPlan(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };

    const { data, error } = await auth.supabase
      .from('study_plans')
      .delete()
      .eq('id', id)
      .eq('user_id', auth.userId)
      .select('id')
      .single();

    if (error || !data) {
      throw new AppError(404, 'NOT_FOUND', 'Study plan not found.');
    }

    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
}

export async function addStudyTask(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { id } = req.params as { id: string };
    const body = req.body as {
      day_number: number;
      day_label: string;
      subject_name: string;
      start_time: string;
      end_time: string;
      topic: string;
      activity: string;
      task_type: 'concept' | 'revision' | 'mock_exam' | 'practice';
      priority: 'High' | 'Medium' | 'Low';
      notes?: string;
    };

    const { data: plan } = await auth.supabase
      .from('study_plans')
      .select('id, created_at')
      .eq('id', id)
      .eq('user_id', auth.userId)
      .single();

    if (!plan) {
      throw new AppError(404, 'NOT_FOUND', 'Study plan not found.');
    }

    const baseIso = new Date(plan.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const taskDate = addDaysIso(baseIso, Math.max(0, body.day_number - 1));

    const { data: created, error } = await auth.supabase
      .from('study_tasks')
      .insert({
        study_plan_id: id,
        user_id: auth.userId,
        day_number: body.day_number,
        day_label: body.day_label,
        task_date: taskDate,
        subject_name: body.subject_name,
        start_time: body.start_time,
        end_time: body.end_time,
        topic: body.topic,
        activity: body.activity,
        task_type: body.task_type,
        priority: body.priority,
        completed: false,
        notes: body.notes ?? null,
        sort_order: 99,
      })
      .select('*')
      .single<StudyTaskRow>();

    if (error || !created) {
      throw new AppError(400, 'TASK_CREATE_FAILED', error?.message ?? 'Unable to add study task.');
    }

    sendSuccess(res, { task: created }, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateStudyTask(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { taskId } = req.params as { taskId: string };
    const updates = req.body as {
      completed?: boolean;
      subject_name?: string;
      start_time?: string;
      end_time?: string;
      topic?: string;
      activity?: string;
      task_type?: 'concept' | 'revision' | 'mock_exam' | 'practice';
      priority?: 'High' | 'Medium' | 'Low';
      notes?: string | null;
    };

    const payload: Record<string, unknown> = { ...updates };
    if (updates.completed !== undefined) {
      payload.completed_at = updates.completed ? new Date().toISOString() : null;
    }

    const { data: updated, error } = await auth.supabase
      .from('study_tasks')
      .update(payload)
      .eq('id', taskId)
      .eq('user_id', auth.userId)
      .select('*')
      .single<StudyTaskRow>();

    if (error || !updated) {
      throw new AppError(404, 'NOT_FOUND', 'Study task not found.');
    }

    sendSuccess(res, { task: updated });
  } catch (error) {
    next(error);
  }
}

export async function deleteStudyTask(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const auth = req.auth!;
    const { taskId } = req.params as { taskId: string };

    const { data, error } = await auth.supabase
      .from('study_tasks')
      .delete()
      .eq('id', taskId)
      .eq('user_id', auth.userId)
      .select('id')
      .single();

    if (error || !data) {
      throw new AppError(404, 'NOT_FOUND', 'Study task not found.');
    }

    sendSuccess(res, { deletedId: data.id });
  } catch (error) {
    next(error);
  }
}
