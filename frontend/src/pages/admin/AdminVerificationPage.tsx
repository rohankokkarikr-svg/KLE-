import { useEffect, useState } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type { KnowledgeItem, VerificationStatus } from '../../types';

const STATUS_OPTIONS: VerificationStatus[] = [
  'VERIFIED_OFFICIAL',
  'USER_REPORTED',
  'PENDING_VERIFICATION',
  'CONFLICTING',
  'OUTDATED',
  'ARCHIVED',
];

export function AdminVerificationPage() {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    void apiRequest<{ items: KnowledgeItem[] }>('/admin/verification-queue')
      .then((data) => setItems(data.items))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const handleStatusChange = async (id: string, nextStatus: VerificationStatus) => {
    setUpdatingId(id);
    try {
      const data = await apiRequest<{ item: KnowledgeItem }>(`/admin/verification/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status: nextStatus }),
      });
      setItems((prev) => prev.map((item) => (item.id === id ? data.item : item)));
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Verification Queue</h1>
        <p className="text-sm text-slate-600">
          Promote verified records, resolve conflicting sources, and archive outdated notices.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading knowledge items...</p>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                    {item.category}
                  </span>
                  <h2 className="text-base font-bold text-slate-900">{item.title}</h2>
                </div>
                <VerificationBadge status={item.verification_status} />
              </div>

              <p className="mt-2 text-sm text-slate-700">{item.content}</p>
              <p className="mt-2 text-xs text-slate-500">Source: {item.source_reference}</p>

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs font-semibold text-slate-600">Set Status:</span>
                {STATUS_OPTIONS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    disabled={updatingId === item.id || item.verification_status === status}
                    onClick={() => void handleStatusChange(item.id, status)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      item.verification_status === status
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
