import { Megaphone, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type { CollegeAnnouncement } from '../../types';

const NOTICE_CATEGORIES = [
  'general',
  'academic',
  'exam',
  'holiday',
  'placement',
  'scholarship',
  'urgent',
] as const;

export function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<CollegeAnnouncement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<(typeof NOTICE_CATEGORIES)[number]>('academic');
  const [priority, setPriority] = useState<'normal' | 'important' | 'urgent'>('normal');
  const [sourceReference, setSourceReference] = useState('Official College Notice');
  const [isPublished, setIsPublished] = useState(true);

  useEffect(() => {
    void apiRequest<{ announcements: CollegeAnnouncement[] }>('/admin/announcements')
      .then((res) => setAnnouncements(res.announcements))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to fetch announcements.')
      )
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ announcement: CollegeAnnouncement }>('/admin/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title,
          content,
          category,
          priority,
          is_published: isPublished,
          verification_status: 'VERIFIED_OFFICIAL',
          source_reference: sourceReference,
        }),
      });
      setAnnouncements((prev) => [res.announcement, ...prev]);
      setTitle('');
      setContent('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish announcement.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/admin/announcements/${id}`, { method: 'DELETE' });
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete announcement.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Announcements &amp; Notices</h1>
        <p className="text-sm text-slate-600">
          Publish verified college circulars and announcements searchable by students and CampusGenie
          AI.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Plus className="h-4 w-4 text-indigo-600" />
          Publish Official Notice
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Notice Title</label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Internal Assessment 1 Timetable Notice"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as (typeof NOTICE_CATEGORIES)[number])}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm capitalize"
            >
              {NOTICE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as 'normal' | 'important' | 'urgent')}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm capitalize"
            >
              <option value="normal">Normal</option>
              <option value="important">Important</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Notice Content</label>
          <textarea
            required
            minLength={5}
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <input
              type="text"
              value={sourceReference}
              onChange={(e) => setSourceReference(e.target.value)}
              placeholder="Source reference"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Publish to Students
            </label>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving ? 'Publishing...' : 'Publish Announcement'}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Megaphone className="h-4 w-4 text-amber-600" />
          All Announcements ({announcements.length})
        </h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading announcements...</p>
        ) : announcements.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No announcements published yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {announcements.map((a) => (
              <div
                key={a.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-start"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{a.title}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-700">
                      {a.category}
                    </span>
                    <VerificationBadge status={a.verification_status} />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{a.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(a.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
