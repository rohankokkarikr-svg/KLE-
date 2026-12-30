import {
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Megaphone,
  MessageSquareText,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';
import type {
  CampusEvent,
  ChatConversation,
  CollegeAnnouncement,
  KnowledgeItem,
  StudyProgress,
  StudyTask,
} from '../../types';

const QUICK_PROMPTS = [
  'What is the minimum attendance required for IA and semester exams?',
  'Explain the college dress code across Monday to Saturday.',
  'What are the college timings, break schedule, and office hours?',
  'Tell me about the library timings and book return rule before exams.',
];

export function StudentDashboardPage() {
  const { profile } = useAuth();
  const [recentChats, setRecentChats] = useState<ChatConversation[]>([]);
  const [highlights, setHighlights] = useState<KnowledgeItem[]>([]);
  const [todayTasks, setTodayTasks] = useState<StudyTask[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<CampusEvent[]>([]);
  const [announcements, setAnnouncements] = useState<CollegeAnnouncement[]>([]);
  const [studyProgress, setStudyProgress] = useState<StudyProgress>({
    totalTasks: 0,
    completedTasks: 0,
    progressPercent: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      try {
        const [chatData, knowledgeData, studyData, eventsData, announcementsData] =
          await Promise.all([
            apiRequest<{ conversations: ChatConversation[] }>('/chat/conversations').catch(() => ({
              conversations: [],
            })),
            apiRequest<{ items: KnowledgeItem[] }>('/college/knowledge').catch(() => ({
              items: [],
            })),
            apiRequest<{ todayTasks: StudyTask[]; overallProgress: StudyProgress }>(
              '/study-planner/today/tasks'
            ).catch(() => ({
              todayTasks: [],
              overallProgress: { totalTasks: 0, completedTasks: 0, progressPercent: 0 },
            })),
            apiRequest<{ events: CampusEvent[] }>('/events/upcoming').catch(() => ({ events: [] })),
            apiRequest<{ announcements: CollegeAnnouncement[] }>('/announcements').catch(() => ({
              announcements: [],
            })),
          ]);
        if (!active) return;
        setRecentChats(chatData.conversations.slice(0, 4));
        setHighlights(knowledgeData.items.slice(0, 4));
        setTodayTasks(studyData.todayTasks);
        setStudyProgress(studyData.overallProgress);
        setUpcomingEvents(eventsData.events.slice(0, 4));
        setAnnouncements(announcementsData.announcements.slice(0, 4));
      } catch {
        // Handled cleanly via empty states if API isn't connected yet
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadDashboard();
    return () => {
      active = false;
    };
  }, []);

  const handleToggleTodayTask = async (task: StudyTask) => {
    const nextCompleted = !task.completed;
    setTodayTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: nextCompleted } : t))
    );
    try {
      await apiRequest(`/study-planner/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: nextCompleted }),
      });
      setStudyProgress((p) => {
        const completedTasks = Math.max(0, p.completedTasks + (nextCompleted ? 1 : -1));
        const progressPercent = p.totalTasks > 0 ? Math.round((completedTasks / p.totalTasks) * 100) : 0;
        return { ...p, completedTasks, progressPercent };
      });
    } catch {
      setTodayTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: task.completed } : t))
      );
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 to-indigo-700 p-7 text-white shadow-sm">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
              KLE Society&apos;s College of BCA, Gokak
            </p>
            <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
              Welcome back, {profile?.full_name ?? 'Student'}
            </h1>
            <p className="mt-2 text-sm text-indigo-100">
              BCA Semester {profile?.semester_number ?? 1} · Division {profile?.division ?? 'A'} ·
              Study Progress: <strong>{studyProgress.progressPercent}%</strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-3 self-start">
            <Link
              to="/student/study-planner"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-500/40 px-4 py-3 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-indigo-500/60"
            >
              <CalendarDays className="h-4 w-4" />
              Study Planner
            </Link>
            <Link
              to="/student/chat"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50"
            >
              <MessageSquareText className="h-4 w-4" />
              Ask CampusGenie AI
            </Link>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3 text-indigo-600">
            <Clock className="h-5 w-5" />
            <h2 className="text-sm font-bold text-slate-900">College Hours</h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Classes: <strong>9:30 AM – 1:30 PM</strong> (Mon–Sat)
          </p>
          <p className="mt-1 text-xs text-slate-500">Break: 11:30–11:45 AM · Office: 9:30 AM–5:30 PM</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3 text-emerald-600">
            <UserCheck className="h-5 w-5" />
            <h2 className="text-sm font-bold text-slate-900">Attendance Rule</h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Minimum <strong>75% per subject</strong> for IA &amp; semester exams.
          </p>
          <p className="mt-1 text-xs text-slate-500">Source: KLE Students&apos; Code of Conduct</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3 text-amber-600">
            <BookOpen className="h-5 w-5" />
            <h2 className="text-sm font-bold text-slate-900">Study Progress</h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {studyProgress.totalTasks > 0
              ? `${studyProgress.completedTasks}/${studyProgress.totalTasks} tasks completed (${studyProgress.progressPercent}%)`
              : 'No study plan tasks scheduled yet'}
          </p>
          <Link
            to="/student/timetable"
            className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
          >
            View Weekly Timetable <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {/* Today's Study Tasks Section */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CalendarDays className="h-4 w-4 text-indigo-600" />
            Today&apos;s Study Tasks
          </h2>
          <Link
            to="/student/timetable"
            className="text-xs font-semibold text-indigo-600 hover:underline"
          >
            Open Timetable
          </Link>
        </div>
        {loading ? (
          <p className="mt-3 text-sm text-slate-500">Loading today&apos;s tasks...</p>
        ) : todayTasks.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600 sm:flex-row">
            <span>No tasks scheduled for today yet. Generate a personalized AI study plan!</span>
            <Link
              to="/student/study-planner"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Generate Study Plan
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {todayTasks.map((task) => (
              <div
                key={task.id}
                className="flex items-start gap-3 rounded-xl border border-slate-200 p-3.5"
              >
                <button
                  type="button"
                  onClick={() => void handleToggleTodayTask(task)}
                  className="mt-0.5 shrink-0"
                >
                  {task.completed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-400 hover:text-indigo-600" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-slate-500">
                    {task.start_time} – {task.end_time} · {task.priority}
                  </p>
                  <p
                    className={`text-sm font-semibold ${
                      task.completed ? 'text-slate-400 line-through' : 'text-slate-900'
                    }`}
                  >
                    {task.subject_name}: {task.topic}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              Suggested Campus Questions
            </h2>
            <Link to="/student/chat" className="text-xs font-semibold text-indigo-600 hover:underline">
              Open Chat
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {QUICK_PROMPTS.map((prompt) => (
              <Link
                key={prompt}
                to="/student/chat"
                state={{ initialPrompt: prompt }}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/40"
              >
                <span>{prompt}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Recent AI Conversations</h2>
            <Link to="/student/history" className="text-xs font-semibold text-indigo-600 hover:underline">
              View All
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading conversations...</p>
          ) : recentChats.length === 0 ? (
            <div className="mt-4 rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
              No conversations yet. Start your first CampusGenie chat!
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {recentChats.map((chat) => (
                <Link
                  key={chat.id}
                  to={`/student/chat/${chat.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50"
                >
                  <span className="truncate font-medium text-slate-800">{chat.title}</span>
                  <span className="ml-3 shrink-0 text-xs text-slate-400">
                    {new Date(chat.last_message_at).toLocaleDateString()}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Calendar className="h-4 w-4 text-indigo-600" />
              Upcoming Campus Events
            </h2>
            <Link to="/student/events" className="text-xs font-semibold text-indigo-600 hover:underline">
              Explore Events
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading upcoming events...</p>
          ) : upcomingEvents.length === 0 ? (
            <div className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
              No upcoming official events published right now. Ask CampusGenie AI or check back soon.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {upcomingEvents.map((ev) => (
                <Link
                  key={ev.id}
                  to="/student/events"
                  className="block rounded-xl border border-slate-200 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{ev.title}</span>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium capitalize text-indigo-700">
                      {ev.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(ev.start_date).toLocaleDateString()}
                    {ev.venue ? ` · ${ev.venue}` : ''}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Megaphone className="h-4 w-4 text-amber-600" />
              Latest Notices &amp; Announcements
            </h2>
            <Link to="/student/resources" className="text-xs font-semibold text-indigo-600 hover:underline">
              Resources &amp; Syllabus
            </Link>
          </div>
          {loading ? (
            <p className="mt-4 text-sm text-slate-500">Loading announcements...</p>
          ) : announcements.length === 0 ? (
            <div className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
              No active announcements at the moment.
            </div>
          ) : (
            <div className="mt-4 space-y-2.5">
              {announcements.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-200 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <VerificationBadge status={item.verification_status} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          to="/student/resources"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-indigo-600" />
            <div>
              <p className="text-sm font-bold text-slate-900">Academic Resource Centre</p>
              <p className="text-xs text-slate-500">RCUB SEP BCA Semesters 1–6 Syllabus &amp; Materials</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
        <Link
          to="/student/facilities"
          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
        >
          <div className="flex items-center gap-3">
            <Building2 className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-sm font-bold text-slate-900">College Facilities, Hostel &amp; Bus</p>
              <p className="text-xs text-slate-500">Timings, Transport, Library, Labs &amp; Support Contacts</p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      {highlights.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Campus Policy &amp; Notice Status</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {highlights.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                  <VerificationBadge status={item.verification_status} />
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-slate-600">{item.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
