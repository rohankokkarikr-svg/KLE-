import { Calendar, Edit3, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type { CampusEvent, VerificationStatus } from '../../types';

const CATEGORIES = [
  'technical',
  'coding',
  'hackathon',
  'workshop',
  'seminar',
  'sports',
  'nss',
  'academic',
  'other',
] as const;

const toLocalDatetimeInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const offsetMs = d.getTimezoneOffset() * 60_000;
  return new Date(d.getTime() - offsetMs).toISOString().slice(0, 16);
};

export function AdminEventsPage() {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('technical');
  const [description, setDescription] = useState('');
  const [venue, setVenue] = useState('BCA Seminar Hall, KLE BCA Gokak');
  const [startDate, setStartDate] = useState('');
  const [registrationDeadline, setRegistrationDeadline] = useState('');
  const [registrationUrl, setRegistrationUrl] = useState('');
  const [organizer, setOrganizer] = useState('KLE BCA Gokak');
  const [eligibility, setEligibility] = useState('All BCA Students');
  const [isPublished, setIsPublished] = useState(true);
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>('VERIFIED_OFFICIAL');

  const loadEvents = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ events: CampusEvent[] }>('/admin/events');
      setEvents(data.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load events.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEvents();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('technical');
    setDescription('');
    setVenue('BCA Seminar Hall, KLE BCA Gokak');
    setStartDate('');
    setRegistrationDeadline('');
    setRegistrationUrl('');
    setOrganizer('KLE BCA Gokak');
    setEligibility('All BCA Students');
    setIsPublished(true);
    setVerificationStatus('VERIFIED_OFFICIAL');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title,
        category,
        description,
        venue,
        start_date: new Date(startDate).toISOString(),
        registration_deadline: registrationDeadline
          ? new Date(registrationDeadline).toISOString()
          : null,
        registration_url: registrationUrl.trim() || '',
        organizer,
        eligibility,
        is_published: isPublished,
        verification_status: verificationStatus,
        source_reference: 'Admin Event Management',
      };
      if (editingId) {
        const res = await apiRequest<{ event: CampusEvent }>(`/admin/events/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setEvents((prev) => prev.map((ev) => (ev.id === editingId ? res.event : ev)));
      } else {
        const res = await apiRequest<{ event: CampusEvent }>('/admin/events', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setEvents((prev) => [res.event, ...prev]);
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save event.');
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (ev: CampusEvent) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setCategory((CATEGORIES.includes(ev.category as (typeof CATEGORIES)[number])
      ? ev.category
      : 'technical') as (typeof CATEGORIES)[number]);
    setDescription(ev.description);
    setVenue(ev.venue ?? '');
    setStartDate(toLocalDatetimeInput(ev.start_date));
    setRegistrationDeadline(toLocalDatetimeInput(ev.registration_deadline));
    setRegistrationUrl(ev.registration_url ?? '');
    setOrganizer(ev.organizer ?? 'KLE BCA Gokak');
    setEligibility(ev.eligibility ?? 'All BCA Students');
    setIsPublished(ev.is_published ?? true);
    setVerificationStatus(ev.verification_status);
  };

  const handleTogglePublish = async (ev: CampusEvent) => {
    try {
      const res = await apiRequest<{ event: CampusEvent }>(`/admin/events/${ev.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_published: !ev.is_published }),
      });
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? res.event : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update event status.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/admin/events/${id}`, { method: 'DELETE' });
      setEvents((prev) => prev.filter((ev) => ev.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete event.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Campus Events Management</h1>
        <p className="text-sm text-slate-600">
          Publish official campus events queried live by CampusGenie AI Function Calling.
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
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Plus className="h-4 w-4 text-indigo-600" />
            {editingId ? 'Edit Campus Event' : 'Create & Publish New Event'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Event Title</label>
            <input
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., KLE BCA Inter-Class Hackathon 2026"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm capitalize"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Venue</label>
            <input
              type="text"
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Start Date &amp; Time</label>
            <input
              type="datetime-local"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Registration Deadline (optional)
            </label>
            <input
              type="datetime-local"
              value={registrationDeadline}
              onChange={(e) => setRegistrationDeadline(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Registration URL (optional)
            </label>
            <input
              type="url"
              value={registrationUrl}
              onChange={(e) => setRegistrationUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Organizer</label>
            <input
              type="text"
              required
              value={organizer}
              onChange={(e) => setOrganizer(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Eligibility</label>
            <input
              type="text"
              value={eligibility}
              onChange={(e) => setEligibility(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-end gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Publish Immediately
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700">Description</label>
          <textarea
            required
            minLength={5}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe event rules, schedule, and team instructions..."
            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : editingId ? 'Update Event' : 'Save Event'}
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Calendar className="h-4 w-4 text-indigo-600" />
          All Events ({events.length})
        </h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading events...</p>
        ) : events.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No events created yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{ev.title}</span>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium capitalize text-indigo-700">
                      {ev.category}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        ev.is_published
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ev.is_published ? 'Published' : 'Draft'}
                    </span>
                    <VerificationBadge status={ev.verification_status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {new Date(ev.start_date).toLocaleString()} · {ev.venue}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTogglePublish(ev)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {ev.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartEdit(ev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(ev.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
