import { env } from '../config/env.js';
import { Type, type Schema } from '@google/genai';
import { z } from 'zod';
import { AppError } from '../utils/http.js';
import { callGeminiWithFallback } from './geminiClient.js';

export const StudyPlanInputSchema = z
  .object({
    course: z.string().trim().min(2).max(60).default('BCA'),
    semester: z.coerce.number().int().min(1).max(6),
    subjects: z.array(z.string().trim().min(1).max(100)).min(1, 'Select at least one subject').max(12),
    examination_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Examination date must be YYYY-MM-DD'),
    daily_available_hours: z.coerce.number().min(0.5).max(14),
    difficult_subjects: z.array(z.string().trim().min(1).max(100)).max(12).default([]),
    preferred_study_time: z.enum(['morning', 'afternoon', 'evening', 'night']).default('evening'),
    duration_days: z.coerce.number().int().min(1).max(30).default(7),
    include_revision_sessions: z.boolean().default(true),
    include_mock_exams: z.boolean().default(true),
  })
  .strict();

export type StudyPlanInput = z.infer<typeof StudyPlanInputSchema>;

const TimeFormatRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const GeneratedTaskSchema = z.object({
  subject: z.string().trim().min(1).max(120),
  start_time: z.string().regex(TimeFormatRegex, 'start_time must be HH:MM (24-hour)'),
  end_time: z.string().regex(TimeFormatRegex, 'end_time must be HH:MM (24-hour)'),
  topic: z.string().trim().min(1).max(200),
  activity: z.string().trim().min(1).max(300),
  task_type: z.enum(['concept', 'revision', 'mock_exam', 'practice']).default('concept'),
  priority: z.enum(['High', 'Medium', 'Low']),
  completed: z.boolean().default(false),
});

export const GeneratedDaySchema = z.object({
  day: z.string().trim().min(2).max(30),
  day_number: z.coerce.number().int().min(1).max(60),
  tasks: z.array(GeneratedTaskSchema).min(1),
});

export const GeneratedStudyPlanSchema = z.object({
  plan_title: z.string().trim().min(3).max(160),
  duration_days: z.coerce.number().int().min(1).max(60),
  subjects: z.array(z.string().trim().min(1)).min(1),
  schedule: z.array(GeneratedDaySchema).min(1),
});

export type GeneratedStudyPlan = z.infer<typeof GeneratedStudyPlanSchema>;

const STUDY_PLAN_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    plan_title: {
      type: Type.STRING,
      description: 'Clear plan title, e.g. "BCA Semester 3 Study Plan"',
    },
    duration_days: {
      type: Type.INTEGER,
      description: 'Total number of days covered in schedule',
    },
    subjects: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'List of subjects scheduled',
    },
    schedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          day: {
            type: Type.STRING,
            description: 'Day of week name (Monday, Tuesday, etc.)',
          },
          day_number: {
            type: Type.INTEGER,
            description: '1-based sequential day number (1..duration_days)',
          },
          tasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                subject: { type: Type.STRING },
                start_time: {
                  type: Type.STRING,
                  description: '24-hour HH:MM start time, e.g. 18:00',
                },
                end_time: {
                  type: Type.STRING,
                  description: '24-hour HH:MM end time, e.g. 19:00',
                },
                topic: { type: Type.STRING },
                activity: { type: Type.STRING },
                task_type: {
                  type: Type.STRING,
                  format: 'enum',
                  enum: ['concept', 'revision', 'mock_exam', 'practice'],
                },
                priority: {
                  type: Type.STRING,
                  format: 'enum',
                  enum: ['High', 'Medium', 'Low'],
                },
                completed: { type: Type.BOOLEAN },
              },
              required: [
                'subject',
                'start_time',
                'end_time',
                'topic',
                'activity',
                'task_type',
                'priority',
                'completed',
              ],
            },
          },
        },
        required: ['day', 'day_number', 'tasks'],
      },
    },
  },
  required: ['plan_title', 'duration_days', 'subjects', 'schedule'],
};

const TIME_WINDOWS: Record<StudyPlanInput['preferred_study_time'], string> = {
  morning: '06:00 to 09:00 (before 9:30 AM KLE BCA classes)',
  afternoon: '14:15 to 17:30 (after 1:30 PM college dismissal)',
  evening: '18:00 to 21:30',
  night: '20:30 to 23:30',
};

export async function generateStructuredStudyPlan(
  input: StudyPlanInput
): Promise<{ plan: GeneratedStudyPlan; latencyMs: number; modelUsed: string }> {
  const startedAt = Date.now();

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const startDayIndex = new Date().getDay();
  const expectedDays = Array.from({ length: input.duration_days }, (_, idx) => {
    const label = dayNames[(startDayIndex + idx) % 7] ?? `Day ${idx + 1}`;
    return `Day ${idx + 1} (${label})`;
  }).join(', ');

  const prompt = `Create a realistic, balanced ${input.duration_days}-day academic study plan for a student at KLE Society's College of BCA, Gokak (RCUB SEP syllabus).

STUDENT PARAMETERS:
- Course: ${input.course} (Semester ${input.semester})
- Today's Date: ${today}
- Target Examination Date: ${input.examination_date}
- Subjects: ${input.subjects.join(', ')}
- Difficult Subjects (must receive Priority "High" and extra slots): ${
    input.difficult_subjects.length > 0 ? input.difficult_subjects.join(', ') : 'None specified'
  }
- Daily Available Study Time: ${input.daily_available_hours} hours/day
- Preferred Study Window: ${input.preferred_study_time} (${TIME_WINDOWS[input.preferred_study_time]})
- Days to Schedule: ${expectedDays}
- Include Revision Sessions: ${input.include_revision_sessions ? 'Yes (schedule dedicated revision tasks)' : 'No'}
- Include Mock Exams / Practice Tests: ${input.include_mock_exams ? 'Yes (schedule timed mock_exam tasks in the final days)' : 'No'}

STRICT RULES:
1. Respect KLE BCA Gokak regular class hours (Monday–Saturday 09:30–13:30); schedule study slots inside or near the student's preferred window (${TIME_WINDOWS[input.preferred_study_time]}).
2. Keep total task duration per day close to ${input.daily_available_hours} hours using valid 24-hour HH:MM start_time and end_time.
3. Always set "completed": false on every generated task.
4. Ensure difficult subjects get "High" priority and extra practice/revision coverage.
5. Make topics concrete and relevant to ${input.course} Semester ${input.semester} subjects.`;

  let lastValidationError: unknown = null;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const { data: response, modelUsed } = await callGeminiWithFallback(
      (ai, model, abortSignal) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0.2,
            responseMimeType: 'application/json',
            responseSchema: STUDY_PLAN_RESPONSE_SCHEMA,
            ...(abortSignal ? { abortSignal } : {}),
          },
        }),
      env.NODE_ENV === 'test' ? env.GEMINI_CHAT_MODEL : 'gemini-3-flash-preview',
      25_000
    );

    const rawText = response.text?.trim() ?? '';
    try {
      const jsonObj = JSON.parse(rawText);
      const validated = GeneratedStudyPlanSchema.safeParse(jsonObj);
      if (validated.success) {
        return {
          plan: validated.data,
          latencyMs: Date.now() - startedAt,
          modelUsed,
        };
      }
      lastValidationError = validated.error.flatten();
    } catch (parseErr) {
      lastValidationError = parseErr instanceof Error ? parseErr.message : 'Invalid JSON output';
    }
  }

  throw new AppError(
    502,
    'AI_SCHEMA_VALIDATION_FAILED',
    'Gemini returned a study plan that failed strict schema validation. Please try generating again.',
    lastValidationError
  );
}
