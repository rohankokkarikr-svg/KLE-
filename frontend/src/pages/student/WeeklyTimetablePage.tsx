import {
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { apiRequest } from '../../services/apiClient';
import type { StudyPlan, StudyProgress, StudyTask } from '../../types';

const PRIORITY_STYLES: Record<StudyTask['priority'], string> = {
  High: 'bg-rose-50 text-rose-700 ring-rose-600/20',
  Medium: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  Low: 'bg-slate-100 text-slate-600 ring-slate-500/20',
};

const TYPE_STYLES: Record<StudyTask['task_type'], string> = {
  concept: 'bg-indigo-50 text-indigo-700',
  revision: 'bg-emerald-50 text-emerald-700',
  mock_exam: 'bg-purple-50 text-purple-700',
  practice: 'bg-sky-50 text-sky-700',
};

export function WeeklyTimetablePage() {
  const { id: routePlanId } = useParams<{ id?: string }>();
  const navigate = useNavigate();

  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [plan, setPlan] = useState<StudyPlan | null>(null);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [progress, setProgress] = useState<StudyProgress>({
    totalTasks: 0,
    completedTasks: 0,
    progressPercent: 0,
  });
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [editingTask, setEditingTask] = useState<StudyTask | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newTask, setNewTask] = useState({
    day_number: 1,
    day_label: 'Monday',
    subject_name: '',
    start_time: '18:00',
    end_time: '19:00',
    topic: '',
    activity: 'Revision & practice questions',
    task_type: 'revision' as StudyTask['task_type'],
    priority: 'High' as StudyTask['priority'],
  });

  const recalcProgress = (list: StudyTask[]): StudyProgress => {
    const totalTasks = list.length;
    const completedTasks = list.filter((t) => t.completed).length;
    const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    return { totalTasks, completedTasks, progressPercent };
  };

  const loadPlan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const listRes = await apiRequest<{ plans: StudyPlan[] }>('/study-planner');
      setPlans(listRes.plans);

      const targetId = routePlanId ?? listRes.plans[0]?.id;
      if (!targetId) {
        setPlan(null);
        setTasks([]);
        return;
      }

      const detail = await apiRequest<{
        plan: StudyPlan;
        tasks: StudyTask[];
        progress: StudyProgress;
      }>(`/study-planner/${targetId}`);

      setPlan(detail.plan);
      setTasks(detail.tasks);
      setProgress(detail.progress);
      setNewTask((prev) => ({
        ...prev,
        subject_name: detail.plan.subjects[0] ?? 'Java',
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load timetable.');
    } finally {
      setLoading(false);
    }
  }, [routePlanId]);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  const toggleTaskComplete = async (task: StudyTask) => {
    const nextCompleted = !task.completed;
    const optimistic = tasks.map((t) =>
      t.id === task.id ? { ...t, completed: nextCompleted } : t
    );
    setTasks(optimistic);
    setProgress(recalcProgress(optimistic));

    try {
      const res = await apiRequest<{ task: StudyTask }>(`/study-planner/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: nextCompleted }),
      });
      const merged = optimistic.map((t) => (t.id === task.id ? res.task : t));
      setTasks(merged);
      setProgress(recalcProgress(merged));
    } catch {
      setTasks(tasks);
      setProgress(recalcProgress(tasks));
    }
  };

  const handleEditSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTask) return;
    const res = await apiRequest<{ task: StudyTask }>(`/study-planner/tasks/${editingTask.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        subject_name: editingTask.subject_name,
        start_time: editingTask.start_time,
        end_time: editingTask.end_time,
        topic: editingTask.topic,
        activity: editingTask.activity,
        task_type: editingTask.task_type,
        priority: editingTask.priority,
        notes: editingTask.notes,
      }),
    });
    const next = tasks.map((t) => (t.id === res.task.id ? res.task : t));
    setTasks(next);
    setEditingTask(null);
  };

  const handleAddTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!plan) return;
    const res = await apiRequest<{ task: StudyTask }>(`/study-planner/${plan.id}/tasks`, {
      method: 'POST',
      body: JSON.stringify(newTask),
    });
    const next = [...tasks, res.task];
    setTasks(next);
    setProgress(recalcProgress(next));
    setShowAddModal(false);
    setNewTask((prev) => ({ ...prev, topic: '' }));
  };

  const handleDeleteTask = async (taskId: string) => {
    await apiRequest(`/study-planner/tasks/${taskId}`, { method: 'DELETE' });
    const next = tasks.filter((t) => t.id !== taskId);
    setTasks(next);
    setProgress(recalcProgress(next));
  };

  const handleRegenerate = async () => {
    if (!plan) return;
    setRegenerating(true);
    try {
      const res = await apiRequest<{
        plan: StudyPlan;
        tasks: StudyTask[];
        progress: StudyProgress;
      }>(`/study-planner/${plan.id}`, {
        method: 'PUT',
        body: JSON.stringify({ regenerate: true }),
      });
      setPlan(res.plan);
      setTasks(res.tasks);
      setProgress(res.progress);
    } finally {
      setRegenerating(false);
    }
  };

  const handleDeletePlan = async () => {
    if (!plan || !window.confirm(`Delete "${plan.plan_title}"?`)) return;
    await apiRequest(`/study-planner/${plan.id}`, { method: 'DELETE' });
    navigate('/student/study-planner', { replace: true });
  };

  const groupedDays = useMemo(() => {
    const filtered = tasks.filter((t) => typeFilter === 'ALL' || t.task_type === typeFilter);
    const map = new Map<string, { dayNumber: number; dayLabel: string; taskDate: string | null; items: StudyTask[] }>();

    for (const t of filtered) {
      const key = `${t.day_number}-${t.day_label}`;
      if (!map.has(key)) {
        map.set(key, {
          dayNumber: t.day_number,
          dayLabel: t.day_label,
          taskDate: t.task_date,
          items: [],
        });
      }
      map.get(key)!.items.push(t);
    }

    return [...map.values()].sort((a, b) => a.dayNumber - b.dayNumber);
  }, [tasks, typeFilter]);

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <h1 className="text-xl font-bold text-slate-900">No Active Weekly Timetable</h1>
        <p className="mt-2 text-sm text-slate-600">
          Create your first AI-generated study plan to inspect and track your weekly schedule.
        </p>
        <Link
          to="/student/study-planner"
          className="mt-6 inline-block rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Open Study Planner
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            {plans.length > 1 && (
              <select
                value={plan.id}
                onChange={(e) => navigate(`/student/study-planner/${e.target.value}`)}
                className="mb-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.plan_title}
                  </option>
                ))}
              </select>
            )}
            <h1 className="text-2xl font-bold text-slate-900">{plan.plan_title}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {plan.course_name} Semester {plan.semester_number} · Exam Date:{' '}
              <strong>{plan.target_exam_date}</strong> · {plan.daily_available_hours} hrs/day (
              {plan.preferred_study_time})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Add Task / Mock Exam
            </button>
            <button
              type="button"
              disabled={regenerating}
              onClick={() => void handleRegenerate()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
              Regenerate
            </button>
            <button
              type="button"
              onClick={() => void handleDeletePlan()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Plan
            </button>
          </div>
        </div>

        <div className="mt-5 grid items-center gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Overall Study Progress</span>
              <span>
                {progress.completedTasks}/{progress.totalTasks} tasks ({progress.progressPercent}%)
              </span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all"
                style={{ width: `${progress.progressPercent}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap justify-start gap-2 sm:justify-end">
            {(['ALL', 'concept', 'revision', 'mock_exam', 'practice'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
                  typeFilter === t
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        {groupedDays.map((day) => (
          <section
            key={`${day.dayNumber}-${day.dayLabel}`}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Day {day.dayNumber} · {day.dayLabel}
                </h2>
                {day.taskDate && <p className="text-xs text-slate-500">{day.taskDate}</p>}
              </div>
              <span className="text-xs font-semibold text-indigo-600">
                {day.items.filter((i) => i.completed).length}/{day.items.length} done
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {day.items.map((task) => (
                <div
                  key={task.id}
                  className={`rounded-xl border p-3.5 transition ${
                    task.completed
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => void toggleTaskComplete(task)}
                      aria-label={`Mark ${task.topic} ${task.completed ? 'incomplete' : 'complete'}`}
                      className="mt-0.5 shrink-0 text-indigo-600"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Circle className="h-5 w-5 text-slate-400 hover:text-indigo-600" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                          <Clock className="h-3.5 w-3.5" />
                          {task.start_time} – {task.end_time}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${TYPE_STYLES[task.task_type]}`}
                          >
                            {task.task_type.replace('_', ' ')}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${PRIORITY_STYLES[task.priority]}`}
                          >
                            {task.priority}
                          </span>
                        </div>
                      </div>

                      <p
                        className={`mt-1 text-sm font-bold ${
                          task.completed ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {task.subject_name}: {task.topic}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">{task.activity}</p>
                      {task.notes && (
                        <p className="mt-1 text-[11px] italic text-slate-500">Note: {task.notes}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingTask(task)}
                        title="Edit task"
                        className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTask(task.id)}
                        title="Delete task"
                        className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {editingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleEditSave(e)}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Edit Study Task</h2>
              <button
                type="button"
                onClick={() => setEditingTask(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <input
              type="text"
              required
              value={editingTask.subject_name}
              onChange={(e) => setEditingTask({ ...editingTask, subject_name: e.target.value })}
              placeholder="Subject"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <input
              type="text"
              required
              value={editingTask.topic}
              onChange={(e) => setEditingTask({ ...editingTask, topic: e.target.value })}
              placeholder="Topic"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={editingTask.start_time}
                onChange={(e) => setEditingTask({ ...editingTask, start_time: e.target.value })}
                placeholder="HH:MM"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={editingTask.end_time}
                onChange={(e) => setEditingTask({ ...editingTask, end_time: e.target.value })}
                placeholder="HH:MM"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <select
                value={editingTask.task_type}
                onChange={(e) =>
                  setEditingTask({
                    ...editingTask,
                    task_type: e.target.value as StudyTask['task_type'],
                  })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="concept">Concept</option>
                <option value="revision">Revision</option>
                <option value="mock_exam">Mock Exam</option>
                <option value="practice">Practice</option>
              </select>
              <select
                value={editingTask.priority}
                onChange={(e) =>
                  setEditingTask({
                    ...editingTask,
                    priority: e.target.value as StudyTask['priority'],
                  })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <textarea
              rows={2}
              value={editingTask.notes ?? ''}
              onChange={(e) => setEditingTask({ ...editingTask, notes: e.target.value })}
              placeholder="Optional study notes..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Save Changes
            </button>
          </form>
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={(e) => void handleAddTask(e)}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Add Study / Mock Exam Task</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                max={plan.duration_days}
                value={newTask.day_number}
                onChange={(e) => setNewTask({ ...newTask, day_number: Number(e.target.value) })}
                placeholder="Day #"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={newTask.day_label}
                onChange={(e) => setNewTask({ ...newTask, day_label: e.target.value })}
                placeholder="Day label (e.g. Sunday)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <input
              type="text"
              required
              value={newTask.subject_name}
              onChange={(e) => setNewTask({ ...newTask, subject_name: e.target.value })}
              placeholder="Subject name"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={newTask.topic}
              onChange={(e) => setNewTask({ ...newTask, topic: e.target.value })}
              placeholder="Topic (e.g. Mock Test Paper 1)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newTask.start_time}
                onChange={(e) => setNewTask({ ...newTask, start_time: e.target.value })}
                placeholder="18:00"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={newTask.end_time}
                onChange={(e) => setNewTask({ ...newTask, end_time: e.target.value })}
                placeholder="19:00"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <select
                value={newTask.task_type}
                onChange={(e) =>
                  setNewTask({ ...newTask, task_type: e.target.value as StudyTask['task_type'] })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="revision">Revision</option>
                <option value="mock_exam">Mock Exam</option>
                <option value="practice">Practice</option>
                <option value="concept">Concept</option>
              </select>
              <select
                value={newTask.priority}
                onChange={(e) =>
                  setNewTask({ ...newTask, priority: e.target.value as StudyTask['priority'] })
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Add Task to Timetable
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
