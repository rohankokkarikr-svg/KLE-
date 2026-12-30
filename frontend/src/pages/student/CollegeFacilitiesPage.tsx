import {
  AlertTriangle,
  Building2,
  Bus,
  Clock,
  Home,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type {
  AttendancePolicy,
  CollegeHoursObject,
  CollegeProfileData,
  CollegeRule,
  FacilityRecord,
  FacultyMember,
  HostelInformation,
  SportsFacility,
  TransportRoute,
} from '../../types';

function formatHours(value: string | CollegeHoursObject | null | undefined, fallback: string): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  const main = value.regular_timings ?? value.timings ?? '';
  const parts: string[] = [];
  if (main) parts.push(value.days ? `${main} (${value.days})` : main);
  else if (value.days) parts.push(value.days);
  if (value.daily_break) parts.push(`Break: ${value.daily_break}`);
  return parts.length > 0 ? parts.join(' · ') : fallback;
}

export function CollegeFacilitiesPage() {
  const [collegeProfile, setCollegeProfile] = useState<CollegeProfileData | null>(null);
  const [facilities, setFacilities] = useState<FacilityRecord[]>([]);
  const [hostelInfo, setHostelInfo] = useState<HostelInformation[]>([]);
  const [transportRoutes, setTransportRoutes] = useState<TransportRoute[]>([]);
  const [sportsFacilities, setSportsFacilities] = useState<SportsFacility[]>([]);
  const [attendancePolicies, setAttendancePolicies] = useState<AttendancePolicy[]>([]);
  const [collegeRules, setCollegeRules] = useState<CollegeRule[]>([]);
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadAll() {
      setLoading(true);
      setError(null);
      try {
        const [colRes, facRes, ruleRes, acadRes] = await Promise.allSettled([
          apiRequest<{ collegeProfile: CollegeProfileData }>('/college'),
          apiRequest<{
            facilities: FacilityRecord[];
            hostelInformation: HostelInformation[];
            transportRoutes: TransportRoute[];
            sportsFacilities: SportsFacility[];
          }>('/college/facilities'),
          apiRequest<{
            attendancePolicies: AttendancePolicy[];
            collegeRules: CollegeRule[];
          }>('/college/rules'),
          apiRequest<{ faculty: FacultyMember[] }>('/college/academic-information'),
        ]);
        if (!active) return;

        const errors: string[] = [];
        if (colRes.status === 'fulfilled') {
          setCollegeProfile(colRes.value.collegeProfile ?? null);
        } else {
          errors.push(
            colRes.reason instanceof Error ? colRes.reason.message : 'College profile unavailable'
          );
        }
        if (facRes.status === 'fulfilled') {
          setFacilities(facRes.value.facilities ?? []);
          setHostelInfo(facRes.value.hostelInformation ?? []);
          setTransportRoutes(facRes.value.transportRoutes ?? []);
          setSportsFacilities(facRes.value.sportsFacilities ?? []);
        } else {
          errors.push(
            facRes.reason instanceof Error ? facRes.reason.message : 'Facilities unavailable'
          );
        }
        if (ruleRes.status === 'fulfilled') {
          setAttendancePolicies(ruleRes.value.attendancePolicies ?? []);
          setCollegeRules(ruleRes.value.collegeRules ?? []);
        } else {
          errors.push(
            ruleRes.reason instanceof Error ? ruleRes.reason.message : 'Rules unavailable'
          );
        }
        if (acadRes.status === 'fulfilled') {
          setFaculty(acadRes.value.faculty ?? []);
        }
        if (errors.length > 0) {
          setError(errors[0] ?? 'Unable to load some campus information.');
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load facilities & rules.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadAll();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          College Facilities, Rules, Hostel &amp; Transport
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Transparent campus information with verification badges distinguishing verified official
          records from user-reported or conflicting items.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading campus information from Supabase...
        </div>
      ) : (
        <>
          {/* College Profile & Timings */}
          {collegeProfile && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                    <Clock className="h-5 w-5 text-indigo-600" />
                    {collegeProfile.college_name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {collegeProfile.address} · Affiliated to {collegeProfile.university_name}
                  </p>
                </div>
                <VerificationBadge status={collegeProfile.verification_status} />
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="font-semibold text-slate-500">Principal</p>
                  <p className="mt-1 font-bold text-slate-900">{collegeProfile.principal_name}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="font-semibold text-slate-500">Class Hours</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {formatHours(collegeProfile.working_hours, '9:30 AM – 1:30 PM (Mon–Sat)')}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="font-semibold text-slate-500">Office Hours</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {formatHours(collegeProfile.office_hours, '9:30 AM – 5:30 PM (Mon–Sat)')}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Rules & Attendance */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Code of Conduct, Dress Code &amp; Attendance Policies
            </h2>
            {attendancePolicies.map((pol) => (
              <div key={pol.id} className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-slate-900">
                    {pol.title} (Minimum {pol.min_percentage}%)
                  </p>
                  <VerificationBadge status={pol.verification_status} />
                </div>
                <p className="mt-1 text-slate-700">{pol.content}</p>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Approval Authority: {pol.approval_authority}
                  {pol.condonation_fee_inr !== null
                    ? ` · Condonation Fee: ₹${pol.condonation_fee_inr} (${pol.is_discretionary ? 'Discretionary' : 'Standard'})`
                    : ''}
                </p>
              </div>
            ))}
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {collegeRules.map((rule) => (
                <div key={rule.id} className="rounded-xl border border-slate-200 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-slate-900">{rule.title}</h3>
                    <VerificationBadge status={rule.verification_status} />
                  </div>
                  <p className="mt-1.5 text-slate-600">{rule.content}</p>
                  {rule.penalty_info && (
                    <p className="mt-1.5 text-[11px] text-slate-500">{rule.penalty_info}</p>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Campus Facilities */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Building2 className="h-4 w-4 text-indigo-600" />
              Library, Computer Labs, Campus Wi-Fi &amp; Student Support
            </h2>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {facilities.map((fac) => (
                <div
                  key={fac.id}
                  className={`rounded-xl border p-4 text-xs ${
                    fac.verification_status === 'CONFLICTING'
                      ? 'border-amber-300 bg-amber-50/40'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-slate-900">{fac.name}</h3>
                    <VerificationBadge status={fac.verification_status} />
                  </div>
                  {fac.timings && (
                    <p className="mt-1 font-medium text-indigo-700">Timings: {fac.timings}</p>
                  )}
                  <p className="mt-1.5 text-slate-600">{fac.content}</p>
                  {fac.rules && <p className="mt-1 text-[11px] text-slate-500">Rules: {fac.rules}</p>}
                  <p className="mt-2 text-[11px] text-slate-400">Source: {fac.source_reference}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p>
                For any urgent grievances or ragging complaints, students may immediately contact
                the Principal, college office, or the official KLE BCA Gokak Grievance &amp;
                Anti-Ragging portals listed at klebcagokak.com.
              </p>
            </div>
          </section>

          {/* Girls' Hostel & Gokak Bus Transport */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Home className="h-4 w-4 text-indigo-600" />
                Hostel Information
              </h2>
              {hostelInfo.map((h) => (
                <div key={h.id} className="mt-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{h.hostel_name}</h3>
                    <VerificationBadge status={h.verification_status} />
                  </div>
                  <p className="text-slate-600">
                    <strong>Eligibility:</strong> {h.eligibility} ·{' '}
                    <strong>Annual Fee:</strong>{' '}
                    {h.annual_fee_inr ? `₹${h.annual_fee_inr.toLocaleString('en-IN')}` : 'Check office'}
                  </p>
                  <p className="text-slate-600">
                    <strong>Timings:</strong> {h.curfew_timings}
                  </p>
                  <p className="text-slate-600">
                    <strong>Leave Policy:</strong> {h.leave_policy}
                  </p>
                  {Array.isArray(h.included_amenities) && h.included_amenities.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {h.included_amenities.map((item) => (
                        <span
                          key={item}
                          className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] text-slate-700"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Bus className="h-4 w-4 text-amber-600" />
                College Bus Transportation
              </h2>
              {transportRoutes.map((tr) => (
                <div key={tr.id} className="mt-4 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{tr.route_name}</h3>
                    <VerificationBadge status={tr.verification_status} />
                  </div>
                  <p className="text-slate-600">
                    <strong>Morning Pickup:</strong> {tr.morning_pickup_time ?? 'TBD'} ·{' '}
                    <strong>Afternoon Drop:</strong> {tr.afternoon_drop_time ?? 'TBD'}
                  </p>
                  <p className="text-slate-600">
                    <strong>Fee:</strong> {tr.fee_info} ({tr.operating_days})
                  </p>
                  {Array.isArray(tr.pickup_points) && tr.pickup_points.length > 0 && (
                    <p className="text-slate-600">
                      <strong>Pickup Points:</strong> {tr.pickup_points.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </section>
          </div>

          {/* Sports & Faculty Directory */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Trophy className="h-4 w-4 text-amber-600" />
                Sports Facilities
              </h2>
              <div className="mt-4 space-y-2.5 text-xs">
                {sportsFacilities.map((sp) => (
                  <div key={sp.id} className="rounded-xl border border-slate-200 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-slate-900">
                        {sp.sport_name} ({sp.sport_type})
                      </p>
                      <VerificationBadge status={sp.verification_status} />
                    </div>
                    <p className="mt-1 text-slate-600">{sp.content}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Venue: {sp.venue} · Equipment:{' '}
                      {sp.equipment_provided ? 'Provided' : 'Student brings'} · Coaching:{' '}
                      {sp.coaching_available ? 'Available' : 'Not available'}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Users className="h-4 w-4 text-indigo-600" />
                Department Leadership &amp; Faculty Directory
              </h2>
              {faculty.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  Faculty roster will appear here once added by administrators.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5 text-xs">
                  {faculty.map((f) => (
                    <div key={f.id} className="rounded-xl border border-slate-200 p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">{f.full_name}</p>
                          <p className="text-slate-600">{f.designation}</p>
                        </div>
                        <VerificationBadge status={f.verification_status} />
                      </div>
                      {(f.qualification || f.email || f.phone || f.special_roles?.length > 0) && (
                        <p className="mt-1 text-slate-500">
                          {[
                            f.qualification,
                            ...(f.special_roles ?? []),
                            f.email,
                            f.phone,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
