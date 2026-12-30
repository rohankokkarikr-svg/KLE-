import { Activity, BarChart3, CalendarDays, MessageSquareText, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/apiClient';
import type { AdminAnalyticsData } from '../../types';

export function AdminAnalyticsPage() {
  const [data, setData] = useState<AdminAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<AdminAnalyticsData>('/admin/analytics')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load analytics.'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Usage Analytics &amp; Audit Logs</h1>
        <p className="text-sm text-slate-600">
          Monitor live Gemini chat, RAG retrieval, Study Planner, and Function Calling telemetry.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading analytics...
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <BarChart3 className="h-5 w-5 text-indigo-600" />
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {data.summary.totalAiRequests}
              </p>
              <p className="text-xs font-medium text-slate-500">Logged AI Operations</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <MessageSquareText className="h-5 w-5 text-emerald-600" />
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {data.summary.totalConversations}
              </p>
              <p className="text-xs font-medium text-slate-500">Total Student Conversations</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <CalendarDays className="h-5 w-5 text-amber-600" />
              <p className="mt-3 text-2xl font-bold text-slate-900">
                {data.summary.totalStudyPlans}
              </p>
              <p className="text-xs font-medium text-slate-500">AI Study Plans Created</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Activity className="h-4 w-4 text-indigo-600" />
              Usage &amp; Latency by AI Feature
            </h2>
            {Object.keys(data.byFeature).length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">No AI requests logged yet.</p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(data.byFeature).map(([feature, stats]) => (
                  <div key={feature} className="rounded-xl border border-slate-200 p-4 text-xs">
                    <p className="font-bold uppercase tracking-wide text-indigo-700">
                      {feature.replace('_', ' ')}
                    </p>
                    <p className="mt-2 text-lg font-bold text-slate-900">{stats.count} calls</p>
                    <p className="text-slate-500">Avg latency: {stats.avgLatencyMs} ms</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">Recent AI Requests</h2>
              <div className="mt-3 space-y-2 text-xs">
                {data.recentUsage.map((row, idx) => (
                  <div
                    key={`${row.created_at}-${idx}`}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{row.feature}</span>
                      <span className="ml-2 text-slate-500">{row.model_name}</span>
                    </div>
                    <span className="text-slate-500">
                      {row.latency_ms ? `${row.latency_ms}ms · ` : ''}
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <ShieldAlert className="h-4 w-4 text-slate-600" />
                Recent Admin Audit Logs
              </h2>
              <div className="mt-3 space-y-2 text-xs">
                {data.auditLogs.map((log) => (
                  <div key={log.id} className="rounded-lg bg-slate-50 px-3 py-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-800">{log.action}</span>
                      <span className="text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{log.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
