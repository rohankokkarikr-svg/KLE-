import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  lookupOfficialWebsiteInfo,
  type WebsiteTopic,
} from '../services/officialWebsite.service.js';

export interface ToolExecutionSummary {
  name: string;
  args: Record<string, unknown>;
  ok: boolean;
  resultCount: number;
}

const UpcomingEventsSchema = z.object({
  days_ahead: z.coerce.number().int().min(1).max(180).default(30),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

const SearchEventsSchema = z.object({
  query: z.string().trim().min(1).max(150),
  include_past: z.boolean().default(false),
});

const EventDetailsSchema = z.object({
  event_id: z.string().uuid().optional(),
  title_query: z.string().trim().min(1).max(150).optional(),
});

const EventsByCategorySchema = z.object({
  category: z.enum([
    'technical',
    'coding',
    'hackathon',
    'workshop',
    'seminar',
    'sports',
    'nss',
    'academic',
    'other',
  ]),
  upcoming_only: z.boolean().default(true),
});

const AcademicCalendarSchema = z.object({
  semester_number: z.coerce.number().int().min(1).max(6).optional(),
  event_type: z.string().trim().optional(),
  upcoming_only: z.boolean().default(false),
});

const SearchNoticesSchema = z.object({
  query: z.string().trim().max(150).optional(),
  category: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(15).default(6),
});

const SearchFacilitiesSchema = z.object({
  topic: z.string().trim().min(1).max(150),
  facility_type: z
    .enum(['all', 'hostel', 'transport', 'library', 'lab', 'sports', 'wifi', 'canteen', 'parking', 'support'])
    .default('all'),
});

const SearchFacultySchema = z.object({
  query: z.string().trim().min(1).max(150),
  semester_number: z.coerce.number().int().min(1).max(6).optional(),
});

const OfficialWebsiteSchema = z.object({
  query: z.string().trim().min(1).max(150),
  topic: z
    .enum(['all', 'events', 'notices', 'academics', 'faculty', 'placements', 'admissions', 'about', 'grievance'])
    .default('all'),
});

function emptyToolResult(entityLabel: string) {
  return {
    ok: true,
    count: 0,
    records: [],
    note: `No published ${entityLabel} found matching your request. Do NOT fabricate any ${entityLabel}, dates, or venues—inform the student honestly and advise checking with the college office.`,
  };
}

export async function executeCampusTool(
  toolName: string,
  rawArgs: Record<string, unknown> | undefined,
  supabase: SupabaseClient
): Promise<{ payload: Record<string, unknown>; summary: ToolExecutionSummary }> {
  const args = rawArgs ?? {};

  try {
    switch (toolName) {
      case 'get_upcoming_events': {
        const parsed = UpcomingEventsSchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid arguments for get_upcoming_events', details: parsed.error.flatten() },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        const nowIso = new Date().toISOString();
        const endDate = new Date(Date.now() + parsed.data.days_ahead * 86400_000).toISOString();

        const { data, error } = await supabase
          .from('events')
          .select('id, title, category, description, venue, start_date, end_date, registration_deadline, registration_url, organizer, eligibility, verification_status, source_reference')
          .eq('is_published', true)
          .gte('start_date', nowIso)
          .lte('start_date', endDate)
          .order('start_date', { ascending: true })
          .limit(parsed.data.limit);

        if (error) {
          return {
            payload: { ok: false, error: error.message },
            summary: { name: toolName, args: parsed.data, ok: false, resultCount: 0 },
          };
        }

        const records = data ?? [];
        const officialWebsiteInfo =
          records.length === 0 && env.NODE_ENV !== 'test'
            ? await lookupOfficialWebsiteInfo('upcoming events workshops celebrations', 'events', 2).catch(() => null)
            : null;
        const payload =
          records.length > 0
            ? { ok: true, count: records.length, events: records }
            : {
                ...emptyToolResult('upcoming events'),
                ...(officialWebsiteInfo ? { officialWebsiteInfo } : {}),
              };
        return {
          payload,
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: records.length },
        };
      }

      case 'search_events': {
        const parsed = SearchEventsSchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid arguments for search_events', details: parsed.error.flatten() },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        const q = parsed.data.query.replace(/[%_,]/g, ' ').trim();
        let query = supabase
          .from('events')
          .select('id, title, category, description, venue, start_date, end_date, registration_deadline, registration_url, organizer, eligibility, verification_status')
          .eq('is_published', true)
          .or(`title.ilike.%${q}%,description.ilike.%${q}%,venue.ilike.%${q}%,organizer.ilike.%${q}%`)
          .order('start_date', { ascending: true })
          .limit(10);

        if (!parsed.data.include_past) {
          query = query.gte('start_date', new Date().toISOString());
        }

        const { data, error } = await query;
        if (error) {
          return {
            payload: { ok: false, error: error.message },
            summary: { name: toolName, args: parsed.data, ok: false, resultCount: 0 },
          };
        }

        const records = data ?? [];
        const officialWebsiteInfo =
          records.length === 0 && env.NODE_ENV !== 'test'
            ? await lookupOfficialWebsiteInfo(parsed.data.query, 'events', 2).catch(() => null)
            : null;
        const payload =
          records.length > 0
            ? { ok: true, count: records.length, events: records }
            : {
                ...emptyToolResult('events'),
                ...(officialWebsiteInfo ? { officialWebsiteInfo } : {}),
              };
        return {
          payload,
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: records.length },
        };
      }

      case 'get_event_details': {
        const parsed = EventDetailsSchema.safeParse(args);
        if (!parsed.success || (!parsed.data.event_id && !parsed.data.title_query)) {
          return {
            payload: { ok: false, error: 'Provide either event_id (UUID) or title_query.' },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        let query = supabase
          .from('events')
          .select('*')
          .eq('is_published', true);

        if (parsed.data.event_id) {
          query = query.eq('id', parsed.data.event_id);
        } else if (parsed.data.title_query) {
          const cleanTitle = parsed.data.title_query.replace(/[%_,]/g, ' ').trim();
          query = query.ilike('title', `%${cleanTitle}%`);
        }

        const { data, error } = await query.limit(3);
        if (error) {
          return {
            payload: { ok: false, error: error.message },
            summary: { name: toolName, args: parsed.data, ok: false, resultCount: 0 },
          };
        }

        const records = data ?? [];
        const payload = records.length > 0 ? { ok: true, count: records.length, event: records[0], matches: records } : emptyToolResult('event details');
        return {
          payload,
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: records.length },
        };
      }

      case 'get_events_by_category': {
        const parsed = EventsByCategorySchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid category parameter', details: parsed.error.flatten() },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        let query = supabase
          .from('events')
          .select('id, title, category, description, venue, start_date, end_date, registration_deadline, registration_url, organizer, verification_status')
          .eq('is_published', true)
          .eq('category', parsed.data.category)
          .order('start_date', { ascending: true })
          .limit(12);

        if (parsed.data.upcoming_only) {
          query = query.gte('start_date', new Date().toISOString());
        }

        const { data, error } = await query;
        if (error) {
          return {
            payload: { ok: false, error: error.message },
            summary: { name: toolName, args: parsed.data, ok: false, resultCount: 0 },
          };
        }

        const records = data ?? [];
        const payload = records.length > 0 ? { ok: true, count: records.length, events: records } : emptyToolResult(`${parsed.data.category} events`);
        return {
          payload,
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: records.length },
        };
      }

      case 'get_academic_calendar': {
        const parsed = AcademicCalendarSchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid arguments for get_academic_calendar' },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        let calQuery = supabase
          .from('academic_calendars')
          .select('id, title, event_type, semester_number, start_date, end_date, description, verification_status, source_reference')
          .eq('is_published', true)
          .order('start_date', { ascending: true, nullsFirst: false })
          .limit(12);

        if (parsed.data.semester_number) {
          calQuery = calQuery.or(`semester_number.eq.${parsed.data.semester_number},semester_number.is.null`);
        }
        if (parsed.data.event_type) {
          calQuery = calQuery.eq('event_type', parsed.data.event_type);
        }

        let examQuery = supabase
          .from('examinations')
          .select('id, exam_type, title, exam_date, start_time, end_time, venue, verification_status, source_reference')
          .eq('is_published', true)
          .order('exam_date', { ascending: true })
          .limit(12);

        if (parsed.data.upcoming_only) {
          const todayIso = new Date().toISOString().slice(0, 10);
          examQuery = examQuery.gte('exam_date', todayIso);
        }

        const [{ data: calRows, error: calErr }, { data: examRows, error: examErr }] = await Promise.all([
          calQuery,
          examQuery,
        ]);

        if (calErr || examErr) {
          return {
            payload: { ok: false, error: calErr?.message || examErr?.message },
            summary: { name: toolName, args: parsed.data, ok: false, resultCount: 0 },
          };
        }

        const total = (calRows?.length ?? 0) + (examRows?.length ?? 0);
        return {
          payload:
            total > 0
              ? { ok: true, calendarEntries: calRows ?? [], publishedExaminations: examRows ?? [] }
              : emptyToolResult('academic calendar entries or examination schedules'),
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: total },
        };
      }

      case 'search_college_notices': {
        const parsed = SearchNoticesSchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid arguments for search_college_notices' },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        let query = supabase
          .from('announcements')
          .select('id, title, content, category, priority, published_at, verification_status, source_reference')
          .eq('is_published', true)
          .order('published_at', { ascending: false })
          .limit(parsed.data.limit);

        if (parsed.data.category) {
          query = query.eq('category', parsed.data.category);
        }
        if (parsed.data.query) {
          const q = parsed.data.query.replace(/[%_,]/g, ' ').trim();
          query = query.or(`title.ilike.%${q}%,content.ilike.%${q}%`);
        }

        const { data, error } = await query;
        if (error) {
          return {
            payload: { ok: false, error: error.message },
            summary: { name: toolName, args: parsed.data, ok: false, resultCount: 0 },
          };
        }

        const records = data ?? [];
        const officialWebsiteInfo =
          records.length === 0 && env.NODE_ENV !== 'test'
            ? await lookupOfficialWebsiteInfo(parsed.data.query ?? 'latest notices admissions events', 'notices', 2).catch(() => null)
            : null;
        const payload =
          records.length > 0
            ? { ok: true, count: records.length, notices: records }
            : {
                ...emptyToolResult('college notices'),
                ...(officialWebsiteInfo ? { officialWebsiteInfo } : {}),
              };
        return {
          payload,
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: records.length },
        };
      }

      case 'search_facilities_information': {
        const parsed = SearchFacilitiesSchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid arguments for search_facilities_information' },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        const ft = parsed.data.facility_type;
        const results: Record<string, unknown> = {};
        let total = 0;

        const [facRes, hostelRes, transRes, sportsRes] = await Promise.all([
          ft === 'all' || ['lab', 'library', 'wifi', 'canteen', 'parking', 'support'].includes(ft)
            ? supabase.from('facilities').select('name, facility_type, availability_status, timings, location, rules, content, verification_status, source_reference')
            : Promise.resolve({ data: [], error: null }),
          ft === 'all' || ft === 'hostel'
            ? supabase.from('hostel_information').select('hostel_name, eligibility, boys_hostel_available, estimated_capacity, annual_fee_inr, included_amenities, curfew_timings, leave_policy, visitor_policy, required_documents, warden_name, warden_contact, meal_timings, verification_status, source_reference')
            : Promise.resolve({ data: [], error: null }),
          ft === 'all' || ft === 'transport'
            ? supabase.from('transport_routes').select('route_name, area_covered, morning_pickup_time, afternoon_drop_time, pickup_points, operating_days, fee_info, contact_info, verification_status, source_reference').eq('is_active', true)
            : Promise.resolve({ data: [], error: null }),
          ft === 'all' || ft === 'sports'
            ? supabase.from('sports_facilities').select('sport_name, sport_type, venue, equipment_provided, coaching_available, competition_levels, content, verification_status, source_reference')
            : Promise.resolve({ data: [], error: null }),
        ]);

        const topicLower = parsed.data.topic.toLowerCase();
        const matchesTopic = (obj: unknown) =>
          ft !== 'all' || JSON.stringify(obj).toLowerCase().includes(topicLower);

        const facFiltered = (facRes.data ?? []).filter(matchesTopic);
        const hostelFiltered = (hostelRes.data ?? []).filter(matchesTopic);
        const transFiltered = (transRes.data ?? []).filter(matchesTopic);
        const sportsFiltered = (sportsRes.data ?? []).filter(matchesTopic);

        if (facFiltered.length > 0) {
          results.facilities = facFiltered;
          total += facFiltered.length;
        }
        if (hostelFiltered.length > 0) {
          results.hostel = hostelFiltered;
          total += hostelFiltered.length;
        }
        if (transFiltered.length > 0) {
          results.transport = transFiltered;
          total += transFiltered.length;
        }
        if (sportsFiltered.length > 0) {
          results.sports = sportsFiltered;
          total += sportsFiltered.length;
        }

        const payload = total > 0 ? { ok: true, count: total, ...results } : emptyToolResult('facilities information');
        return {
          payload,
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: total },
        };
      }

      case 'search_faculty_information': {
        const parsed = SearchFacultySchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid arguments for search_faculty_information' },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        const { data: facData, error: facErr } = await supabase
          .from('faculty')
          .select('id, full_name, designation, qualification, special_roles, is_teaching, verification_status, source_reference, content')
          .eq('is_active', true)
          .order('is_teaching', { ascending: false });

        if (facErr) {
          return {
            payload: { ok: false, error: facErr.message },
            summary: { name: toolName, args: parsed.data, ok: false, resultCount: 0 },
          };
        }

        const qLower = parsed.data.query.toLowerCase();
        const terms = qLower
          .replace(/\bma['’]?am\b/g, 'madam')
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length >= 3 && !['the', 'and', 'for', 'does', 'madam', 'sir', 'teach', 'teaches', 'student', 'students', 'sem', 'semester'].includes(t));

        const semTerm = parsed.data.semester_number ? `${parsed.data.semester_number}` : null;
        const rows = facData ?? [];
        const matched =
          qLower === 'all' || qLower === 'faculty' || (terms.length === 0 && !semTerm)
            ? rows
            : rows.filter((row) => {
                const hay = JSON.stringify(row).toLowerCase();
                const termHit = terms.some((t) => hay.includes(t));
                const semHit = semTerm ? hay.includes(`${semTerm}th`) || hay.includes(`semester ${semTerm}`) : false;
                return termHit || semHit;
              });

        const officialWebsiteInfo =
          matched.length === 0 && env.NODE_ENV !== 'test'
            ? await lookupOfficialWebsiteInfo(parsed.data.query, 'faculty', 2).catch(() => null)
            : null;

        const payload =
          matched.length > 0
            ? { ok: true, count: matched.length, faculty: matched }
            : {
                ...emptyToolResult('faculty information'),
                ...(officialWebsiteInfo ? { officialWebsiteInfo } : {}),
              };

        return {
          payload,
          summary: { name: toolName, args: parsed.data, ok: true, resultCount: matched.length },
        };
      }

      case 'fetch_official_website_info': {
        const parsed = OfficialWebsiteSchema.safeParse(args);
        if (!parsed.success) {
          return {
            payload: { ok: false, error: 'Invalid arguments for fetch_official_website_info', details: parsed.error.flatten() },
            summary: { name: toolName, args, ok: false, resultCount: 0 },
          };
        }

        const websiteResult = await lookupOfficialWebsiteInfo(
          parsed.data.query,
          parsed.data.topic as WebsiteTopic,
          2
        );
        return {
          payload: { ok: true, count: websiteResult.pages.length, ...websiteResult },
          summary: {
            name: toolName,
            args: parsed.data,
            ok: true,
            resultCount: websiteResult.pages.length,
          },
        };
      }

      default:
        return {
          payload: { ok: false, error: `Unknown tool requested: ${toolName}` },
          summary: { name: toolName, args, ok: false, resultCount: 0 },
        };
    }
  } catch (err) {
    return {
      payload: {
        ok: false,
        error: err instanceof Error ? err.message : 'Unexpected database tool failure.',
      },
      summary: { name: toolName, args, ok: false, resultCount: 0 },
    };
  }
}
