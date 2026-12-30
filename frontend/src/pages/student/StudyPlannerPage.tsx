import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import type { StudyPlan, StudyProgress } from '../../types';

const SEMESTER_SUBJECT_SUGGESTIONS: Record<number, string[]> = {
  1: ['C Programming', 'Digital Fundamentals', 'Mathematical Foundations', 'English'],
  2: ['Data Structures', 'Discrete Mathematics', 'Computer Organization', 'Database Concepts'],
  3: ['Java Programming', 'Python Programming', 'Operating Systems', 'Computer Networks'],
  4: ['Advanced Java', 'DBMS & SQL', 'Software Engineering', 'Web Technologies'],
  5: ['Design & Analysis of Algorithms', 'PHP & MySQL', 'Cloud Computing', 'Artificial Intelligence'],
  6: ['Information Security', 'Data Science', 'Project Work', 'Mobile Application Dev'],
};

function defaultExamDate(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 21);
  return dt.toISOString().slice(0, 10);
}

export function StudyPlannerPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();

  const initialSem = profile?.semester_number ?? 3;
  const [course, setCourse] = useState('BCA');
  const [semester, setSemester] = useState(initialSem);
  const [subjects, setSubjects] = useState<string[]>(
    SEMESTER_SUBJECT_SUGGESTIONS[initialSem] ?? ['Java', 'Python', 'Operating Systems']
  );
  const [newSubject, setNewSubject] = useState('');
  const [difficultSubjects, setDifficultSubjects] = useState<string[]>([]);
  const [examinationDate, setExaminationDate] = useState(defaultExamDate);
  const [dailyHours, setDailyHours] = useState(3);
  const [preferredTime, setPreferredTime] = useState<'morning' | 'afternoon' | 'evening' | 'night'>(
    profile?.preferred_study_time ?? 'evening'
  );
  const [durationDays, setDurationDays] = useState(7);
  const [includeRevision, setIncludeRevision] = useState(true);
  const [includeMocks, setIncludeMocks] = useState(true);

  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    try {
      const res = await apiRequest<{ plans: StudyPlan[] }>('/study-planner');
      setPlans(res.plans);
    } catch {
      setPlans([]);
    } finally {
      setLoadingPlans(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const handleSemesterChange = (sem: number) => {
    setSemester(sem);
    setSubjects(SEMESTER_SUBJECT_SUGGESTIONS[sem] ?? ['Subject 1', 'Subject 2']);
    setDifficultSubjects([]);
  };

  const handleAddSubject = () => {
    const clean = newSubject.trim();
    if (!clean || subjects.includes(clean)) return;
    setSubjects((prev) => [...prev, clean]);
    setNewSubject('');
  };

  const handleRemoveSubject = (subj: string) => {
    setSubjects((prev) => prev.filter((s) => s !== subj));
    setDifficultSubjects((prev) => prev.filter((s) => s !== subj));
  };

  const toggleDifficult = (subj: string) => {
    setDifficultSubjects((prev) =>
      prev.includes(subj) ? prev.filter((s) => s !== subj) : [...prev, subj]
    );
  };

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (subjects.length === 0) {
      setError('Add at least one subject to build your study plan.');
      return;
    }

    setError(null);
    setGenerating(true);

    try {
      const res = await apiRequest<{ plan: StudyPlan; progress: StudyProgress }>(
        '/study-planner/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            course,
            semester,
            subjects,
            examination_date: examinationDate,
            daily_available_hours: Number(dailyHours),
            difficult_subjects: difficultSubjects,
            preferred_study_time: preferredTime,
            duration_days: Number(durationDays),
            include_revision_sessions: includeRevision,
            include_mock_exams: includeMocks,
          }),
        }
      );

      navigate(`/student/study-planner/${res.plan.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate study plan.');
    } finally {
      setGenerating(false);
    }
  };

  const handleRegenerate = async (planId: string) => {
    setRegeneratingId(planId);
    setError(null);
    try {
      await apiRequest(`/study-planner/${planId}`, {
        method: 'PUT',
        body: JSON.stringify({ regenerate: true }),
      });
      navigate(`/student/study-planner/${planId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate plan.');
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleDelete = async (planId: string, title: string) => {
    if (!window.confirm(`Delete study plan "${title}"?`)) return;
    await apiRequest(`/study-planner/${planId}`, { method: 'DELETE' });
    setPlans((prev) => prev.filter((p) => p.id !== planId));
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Study Planner</h1>
        <p className="mt-1 text-sm text-slate-600">
          Generate a schema-validated, personalized study timetable aligned with your KLE BCA
          classes (9:30 AM – 1:30 PM), difficult subjects, and target exam date.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={(e) => void handleGenerate(e)}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7"
        >
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Sparkles className="h-5 w-5 text-indigo-600" />
            Create Personalized Study Plan
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Course</label>
              <input
                type="text"
                required
                value={course}
                onChange={(e) => setCourse(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">Semester</label>
              <select
                value={semester}
                onChange={(e) => handleSemesterChange(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {[1, 2, 3, 4, 5, 6].map((s) => (
                  <option key={s} value={s}>
                    Semester {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Examination Date
              </label>
              <input
                type="date"
                required
                value={examinationDate}
                onChange={(e) => setExaminationDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Subjects (click a subject below to toggle &ldquo;Difficult / High Priority&rdquo;)
            </label>
            <div className="mt-2 flex flex-wrap gap-2">
              {subjects.map((subj) => {
                const isDiff = difficultSubjects.includes(subj);
                return (
                  <div
                    key={subj}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ring-1 ${
                      isDiff
                        ? 'bg-rose-50 text-rose-700 ring-rose-300'
                        : 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDifficult(subj)}
                      title="Toggle Difficult Subject Priority"
                    >
                      {subj} {isDiff ? '★ Difficult' : ''}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveSubject(subj)}
                      className="rounded-full p-0.5 hover:bg-white/70"
                      aria-label={`Remove ${subj}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubject();
                  }
                }}
                placeholder="Add another subject (e.g. DBMS)"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={handleAddSubject}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Daily Study Hours
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={12}
                required
                value={dailyHours}
                onChange={(e) => setDailyHours(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Preparation Days
              </label>
              <input
                type="number"
                min={1}
                max={30}
                required
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Preferred Study Time
              </label>
              <select
                value={preferredTime}
                onChange={(e) =>
                  setPreferredTime(e.target.value as 'morning' | 'afternoon' | 'evening' | 'night')
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="morning">Morning (Before 9:30 AM)</option>
                <option value="afternoon">Afternoon (After 1:30 PM)</option>
                <option value="evening">Evening (6:00–9:30 PM)</option>
                <option value="night">Night (8:30–11:30 PM)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1 text-xs font-medium text-slate-700">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeRevision}
                onChange={(e) => setIncludeRevision(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Schedule Revision Sessions
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeMocks}
                onChange={(e) => setIncludeMocks(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Schedule Mock Exams
            </label>
          </div>

          <button
            type="submit"
            disabled={generating}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Generating Structured Schedule...
              </>
            ) : (
              <>
                <CalendarDays className="h-4 w-4" /> Generate AI Study Plan
              </>
            )}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <BookOpen className="h-4 w-4 text-indigo-600" />
              Your Study Plans
            </h2>
            {plans.length > 0 && (
              <Link
                to="/student/timetable"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Open Active Timetable
              </Link>
            )}
          </div>

          {loadingPlans ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
              Loading saved study plans...
            </div>
          ) : plans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No study plans yet. Fill out the planner on the left to generate your weekly
              timetable!
            </div>
          ) : (
            plans.map((plan) => {
              const pct = plan.progress?.progressPercent ?? 0;
              return (
                <div
                  key={plan.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{plan.plan_title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {plan.course_name} Sem {plan.semester_number} · {plan.duration_days} days ·
                        Exam: {plan.target_exam_date}
                      </p>
                    </div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      {pct}%
                    </span>
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    {plan.progress?.completedTasks ?? 0} of {plan.progress?.totalTasks ?? 0} tasks
                    completed
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <Link
                      to={`/student/study-planner/${plan.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                    >
                      Open Timetable <ArrowRight className="h-3.5 w-3.5" />
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={regeneratingId === plan.id}
                        onClick={() => void handleRegenerate(plan.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${regeneratingId === plan.id ? 'animate-spin' : ''}`}
                        />
                        Regenerate
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(plan.id, plan.plan_title)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete study plan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
