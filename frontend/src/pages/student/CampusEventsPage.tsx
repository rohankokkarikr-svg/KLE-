import {
  Calendar,
  ExternalLink,
  MapPin,
  Megaphone,
  MessageSquareText,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type { CampusEvent, CollegeAnnouncement } from '../../types';

const EVENT_CATEGORIES = [
  'all',
  'technical',
  'coding',
  'hackathon',
  'workshop',
  'seminar',
  'sports',
  'nss',
  'academic',
  'other',
];

export function CampusEventsPage() {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [announcements, setAnnouncements] = useState<CollegeAnnouncement[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CampusEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      if (upcomingOnly) params.set('upcoming', 'true');

      const [evRes, annRes] = await Promise.all([
        apiRequest<{ events: CampusEvent[] }>(`/events?${params.toString()}`),
        apiRequest<{ announcements: CollegeAnnouncement[] }>('/announcements').catch(() => ({
          announcements: [],
        })),
      ]);
      setEvents(evRes.events);
      setAnnouncements(annRes.announcements);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campus events.');
    } finally {
      setLoading(false);
    }
  }, [category, search, upcomingOnly]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Campus Events &amp; Notices</h1>
          <p className="mt-1 text-sm text-slate-600">
            Live college events, technical fests, hackathons, NSS drives, and verified announcements.
          </p>
        </div>
        <Link
          to="/student/chat"
          state={{ initialPrompt: 'What upcoming college events are happening?' }}
          className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <MessageSquareText className="h-4 w-4" />
          Ask CampusGenie About Events
        </Link>
      </div>

      {/* Announcements Banner */}
      {announcements.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
            <Megaphone className="h-4 w-4 text-amber-600" />
            Official College Announcements ({announcements.length})
          </div>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {announcements.slice(0, 4).map((ann) => (
              <div key={ann.id} className="rounded-xl border border-amber-200/80 bg-white p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900">{ann.title}</h3>
                  <div className="flex items-center gap-1.5">
                    {ann.priority !== 'normal' && (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold uppercase text-rose-700">
                        {ann.priority}
                      </span>
                    )}
                    <VerificationBadge status={ann.verification_status} />
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{ann.content}</p>
                <p className="mt-2 text-[11px] text-slate-400">
                  Published {new Date(ann.published_at).toLocaleDateString()}
                  {ann.source_reference ? ` · ${ann.source_reference}` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hackathons, coding contests, NSS, workshops..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={upcomingOnly}
              onChange={(e) => setUpcomingOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Upcoming Only
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {EVENT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                category === cat
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {cat.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading campus events from Supabase...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-base font-bold text-slate-900">No Matching Events Found</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
            KLE BCA Gokak conducts technical fests, coding competitions, hackathons, industrial
            visits, and NSS activities (no annual cultural fest). New event dates appear here as soon
            as college administrators publish them.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
            <article
              key={ev.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-indigo-700">
                    {ev.category.replace('_', ' ')}
                  </span>
                  <VerificationBadge status={ev.verification_status} />
                </div>
                <h2 className="mt-3 text-base font-bold text-slate-900">{ev.title}</h2>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                  {ev.description}
                </p>
                <div className="mt-3 space-y-1 text-xs text-slate-500">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                    {new Date(ev.start_date).toLocaleString()}
                  </p>
                  {ev.venue && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-slate-400" />
                      {ev.venue}
                    </p>
                  )}
                  {ev.eligibility && (
                    <p className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-slate-400" />
                      {ev.eligibility}
                    </p>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(ev)}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  View Details
                </button>
                {ev.registration_url && (
                  <a
                    href={ev.registration_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    Register <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Event Details Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold capitalize text-indigo-700">
                  {selectedEvent.category.replace('_', ' ')}
                </span>
                <h2 className="mt-2 text-xl font-bold text-slate-900">{selectedEvent.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-3">
              <VerificationBadge status={selectedEvent.verification_status} />
            </div>
            <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
              {selectedEvent.description}
            </p>
            <dl className="mt-5 grid gap-2.5 rounded-xl bg-slate-50 p-4 text-xs">
              <div>
                <dt className="font-semibold text-slate-500">Starts</dt>
                <dd className="text-slate-900">
                  {new Date(selectedEvent.start_date).toLocaleString()}
                </dd>
              </div>
              {selectedEvent.end_date && (
                <div>
                  <dt className="font-semibold text-slate-500">Ends</dt>
                  <dd className="text-slate-900">
                    {new Date(selectedEvent.end_date).toLocaleString()}
                  </dd>
                </div>
              )}
              {selectedEvent.venue && (
                <div>
                  <dt className="font-semibold text-slate-500">Venue</dt>
                  <dd className="text-slate-900">{selectedEvent.venue}</dd>
                </div>
              )}
              {selectedEvent.organizer && (
                <div>
                  <dt className="font-semibold text-slate-500">Organizer</dt>
                  <dd className="text-slate-900">{selectedEvent.organizer}</dd>
                </div>
              )}
              {selectedEvent.registration_deadline && (
                <div>
                  <dt className="font-semibold text-slate-500">Registration Deadline</dt>
                  <dd className="text-rose-700">
                    {new Date(selectedEvent.registration_deadline).toLocaleString()}
                  </dd>
                </div>
              )}
              {selectedEvent.source_reference && (
                <div>
                  <dt className="font-semibold text-slate-500">Source</dt>
                  <dd className="text-slate-700">{selectedEvent.source_reference}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              {selectedEvent.registration_url && (
                <a
                  href={selectedEvent.registration_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Open Registration Link <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
