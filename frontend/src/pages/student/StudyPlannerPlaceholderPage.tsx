import { CalendarDays } from 'lucide-react';
import { Link } from 'react-router-dom';

export function StudyPlannerComingPage() {
  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <CalendarDays className="mx-auto h-10 w-10 text-indigo-600" />
      <h1 className="mt-4 text-2xl font-bold text-slate-900">AI Study Planner (Checkpoint 4)</h1>
      <p className="mt-2 text-sm text-slate-600">
        This protected student route is active and wired to RBAC. Personalized structured-JSON
        weekly timetables and study task tracking will be built in Checkpoint 4 after Checkpoint 2 &amp;
        3 verification.
      </p>
      <Link
        to="/student/chat"
        className="mt-6 inline-block rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
      >
        Ask CampusGenie AI in the meantime
      </Link>
    </div>
  );
}
