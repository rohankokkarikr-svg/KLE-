import { PlusCircle } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type { KnowledgeItem, VerificationStatus } from '../../types';

export function AdminKnowledgeBasePage() {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('attendance');
  const [content, setContent] = useState('');
  const [sourceType, setSourceType] = useState('ADMIN_ENTRY');
  const [sourceReference, setSourceReference] = useState('');
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('VERIFIED_OFFICIAL');
  const [conflictNote, setConflictNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void apiRequest<{ items: KnowledgeItem[] }>('/knowledge/items')
      .then((res) => setItems(res.items))
      .finally(() => setLoading(false));
  }, []);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ item: KnowledgeItem }>('/knowledge/items', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          content,
          tags: [category],
          source_type: sourceType,
          source_reference: sourceReference,
          verification_status: verificationStatus,
          conflict_note: conflictNote || null,
        }),
      });
      setItems((prev) => [res.item, ...prev]);
      setTitle('');
      setContent('');
      setSourceReference('');
      setConflictNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Knowledge Base Management</h1>
        <p className="text-sm text-slate-600">
          Add structured college policies and campus facts with provenance metadata.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleAdd(e)}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="flex items-center gap-2 text-base font-bold text-slate-900">
          <PlusCircle className="h-5 w-5 text-indigo-600" />
          Add Institutional Knowledge Record
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Record title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
          />
          <input
            type="text"
            required
            placeholder="Category (e.g. hostel, fees)"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <textarea
          required
          rows={3}
          placeholder="Official or reported details..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <select
            value={sourceType}
            onChange={(e) => setSourceType(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ADMIN_ENTRY">Admin Entry</option>
            <option value="OFFICIAL_DOCUMENT">Official Document</option>
            <option value="OFFICIAL_WEBSITE">Official Website</option>
            <option value="USER_REPORTED">User Reported</option>
          </select>

          <select
            value={verificationStatus}
            onChange={(e) => setVerificationStatus(e.target.value as VerificationStatus)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="VERIFIED_OFFICIAL">VERIFIED_OFFICIAL</option>
            <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
            <option value="USER_REPORTED">USER_REPORTED</option>
            <option value="CONFLICTING">CONFLICTING</option>
          </select>

          <input
            type="text"
            required
            placeholder="Source reference / circular #"
            value={sourceReference}
            onChange={(e) => setSourceReference(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Knowledge Record'}
        </button>
      </form>

      <div className="space-y-3">
        {loading ? (
          <p className="text-sm text-slate-500">Loading knowledge base...</p>
        ) : (
          items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase text-indigo-600">
                    {item.category}
                  </span>
                  <h2 className="font-bold text-slate-900">{item.title}</h2>
                </div>
                <VerificationBadge status={item.verification_status} />
              </div>
              <p className="mt-2 text-sm text-slate-700">{item.content}</p>
              <p className="mt-2 text-xs text-slate-500">Source: {item.source_reference}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
