import { AlertTriangle, CheckCircle2, Clock, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/apiClient';

interface OverviewResponse {
  metrics: {
    totalStudents: number;
    pendingVerification: number;
    conflictingRecords: number;
    verifiedRecords: number;
    indexedDocuments?: number;
    publishedEvents?: number;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    entity_type: string;
    summary: string;
    created_at: string;
  }>;
}

export function AdminDashboardPage() {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiRequest<OverviewResponse>('/admin/overview')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  const m = data?.metrics;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Administrator Overview</h1>
        <p className="text-sm text-slate-600">
          Protected college governance dashboard for KLE Society&apos;s College of BCA, Gokak.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <Users className="h-5 w-5 text-indigo-600" />
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {loading ? '...' : m?.totalStudents ?? 0}
          </p>
          <p className="text-xs font-medium text-slate-500">Registered Students</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {loading ? '...' : m?.verifiedRecords ?? 0}
          </p>
          <p className="text-xs font-medium text-slate-500">Verified Official Records</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <Clock className="h-5 w-5 text-amber-600" />
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {loading ? '...' : m?.pendingVerification ?? 0}
          </p>
          <p className="text-xs font-medium text-slate-500">Pending / User Reported</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <AlertTriangle className="h-5 w-5 text-rose-600" />
          <p className="mt-3 text-2xl font-bold text-slate-900">
            {loading ? '...' : m?.conflictingRecords ?? 0}
          </p>
          <p className="text-xs font-medium text-slate-500">Conflicting Records</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Quick Governance Actions</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to="/admin/documents"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Upload &amp; Index Documents
            </Link>
            <Link
              to="/admin/verification"
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Review Verification Queue
            </Link>
            <Link
              to="/admin/students"
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Manage Students
            </Link>
            <Link
              to="/admin/events"
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Publish Events ({m?.publishedEvents ?? 0})
            </Link>
            <Link
              to="/admin/analytics"
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              AI Analytics ({m?.indexedDocuments ?? 0} Docs)
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Recent Admin Audit Logs</h2>
          {!data?.recentActivity.length ? (
            <p className="mt-3 text-sm text-slate-500">No administrative actions recorded yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {data.recentActivity.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs"
                >
                  <span className="font-medium text-slate-800">{log.summary}</span>
                  <span className="ml-3 shrink-0 text-slate-400">
                    {new Date(log.created_at).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
