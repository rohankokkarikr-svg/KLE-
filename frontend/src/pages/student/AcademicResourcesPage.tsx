import {
  BookOpen,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  FileText,
  GraduationCap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type {
  AcademicCalendarEntry,
  AcademicResource,
  AcademicYear,
  ExaminationEntry,
  SemesterInfo,
  SubjectItem,
} from '../../types';

interface AcademicInfoResponse {
  academicYears: AcademicYear[];
  semesters: SemesterInfo[];
  subjects: SubjectItem[];
  academicCalendars: AcademicCalendarEntry[];
  examinations: ExaminationEntry[];
  resources: AcademicResource[];
}

export function AcademicResourcesPage() {
  const [data, setData] = useState<AcademicInfoResponse>({
    academicYears: [],
    semesters: [],
    subjects: [],
    academicCalendars: [],
    examinations: [],
    resources: [],
  });
  const [selectedSemester, setSelectedSemester] = useState<number>(0);
  const [expandedSubjectId, setExpandedSubjectId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await apiRequest<AcademicInfoResponse>('/college/academic-information');
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load academic resources.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const getSubjectSem = (s: SubjectItem) => s.semesters?.semester_number ?? s.semester_number ?? 1;

  const filteredSubjects =
    selectedSemester === 0
      ? data.subjects
      : data.subjects.filter((s) => getSubjectSem(s) === selectedSemester);

  const filteredResources =
    selectedSemester === 0
      ? data.resources
      : data.resources.filter(
          (r) => r.semester_number === null || r.semester_number === selectedSemester
        );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Academic Resource Centre &amp; Syllabus</h1>
          <p className="mt-1 text-sm text-slate-600">
            Official RCUB State Education Policy (SEP) BCA Semesters 1–6 curriculum, study
            materials, academic calendar, and exam info.
          </p>
        </div>
        <Link
          to="/student/study-planner"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <GraduationCap className="h-4 w-4" />
          Build Study Plan
        </Link>
      </div>

      {/* Semester Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedSemester(0)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              selectedSemester === 0
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Semesters (1–6)
          </button>
          {[1, 2, 3, 4, 5, 6].map((sem) => (
            <button
              key={sem}
              type="button"
              onClick={() => setSelectedSemester(sem)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                selectedSemester === sem
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Sem {sem}
            </button>
          ))}
        </div>
        {data.academicYears.length > 0 && (
          <div className="text-xs text-slate-500">
            Curriculum:{' '}
            <strong className="text-slate-800">
              {data.academicYears[0].framework ?? 'RCUB SEP'} (
              {data.academicYears[0].year_label ?? data.academicYears[0].label ?? 'Current'})
            </strong>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Official Academic Resources */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <FileText className="h-4 w-4 text-indigo-600" />
          Syllabus PDFs, Question Papers &amp; Academic Materials
        </h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading academic resources...</p>
        ) : filteredResources.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
            No academic resources listed for this semester filter yet.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {filteredResources.map((res) => (
              <div
                key={res.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold uppercase text-indigo-700">
                      {res.resource_type.replace('_', ' ')}
                      {res.semester_number ? ` · Sem ${res.semester_number}` : ''}
                    </span>
                    <VerificationBadge status={res.verification_status} />
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900">{res.title}</h3>
                  {res.description && (
                    <p className="mt-1 text-xs text-slate-600">{res.description}</p>
                  )}
                  <p className="mt-2 text-[11px] text-slate-400">Source: {res.source_reference}</p>
                </div>
                {(res.external_url || res.file_path) && (
                  <a
                    href={res.external_url ?? res.file_path ?? '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Open Resource <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Subjects & Syllabus Breakdown */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <BookOpen className="h-4 w-4 text-indigo-600" />
          BCA Subjects &amp; Syllabus Units ({filteredSubjects.length})
        </h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading syllabus subjects...</p>
        ) : filteredSubjects.length === 0 ? (
          <div className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
            No structured subjects added for this semester yet. Administrators can add semester
            subjects or upload the RCUB syllabus PDF in the Admin Dashboard.
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {filteredSubjects.map((sub) => {
              const isOpen = expandedSubjectId === sub.id;
              return (
                <div key={sub.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800">
                          {sub.subject_code}
                        </span>
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                          Sem {getSubjectSem(sub)} · {sub.subject_type}
                        </span>
                        {sub.credits !== null && (
                          <span className="text-xs text-slate-500">{sub.credits} Credits</span>
                        )}
                        <VerificationBadge status={sub.verification_status} />
                      </div>
                      <h3 className="mt-1.5 text-sm font-bold text-slate-900">
                        {sub.subject_name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setExpandedSubjectId(isOpen ? null : sub.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {isOpen ? (
                        <>
                          Hide Units <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          View Units &amp; Outcomes <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                  {isOpen && (
                    <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 text-xs">
                      {sub.course_outcomes?.length > 0 && (
                        <div>
                          <p className="font-semibold text-slate-700">Course Outcomes:</p>
                          <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
                            {sub.course_outcomes.map((co, idx) => (
                              <li key={idx}>{co}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {sub.units?.length > 0 ? (
                        <div>
                          <p className="font-semibold text-slate-700">Syllabus Units:</p>
                          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                            {sub.units.map((u, idx) =>
                              typeof u === 'string' ? (
                                <div key={idx} className="rounded-lg bg-slate-50 p-2.5">
                                  <p className="font-semibold text-slate-800">{u}</p>
                                </div>
                              ) : (
                                <div key={idx} className="rounded-lg bg-slate-50 p-2.5">
                                  <p className="font-semibold text-slate-800">
                                    Unit {u.unit_number}: {u.title}
                                  </p>
                                  {u.topics && <p className="mt-0.5 text-slate-600">{u.topics}</p>}
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-500">
                          Unit-wise breakdown available via the uploaded RCUB syllabus PDF in
                          Knowledge Centre / Ask CampusGenie AI.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Academic Calendar & Examinations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CalendarDays className="h-4 w-4 text-emerald-600" />
            Academic Calendar
          </h2>
          {data.academicCalendars.length === 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
              No academic calendar entries published yet. Verify term dates with the college office.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.academicCalendars.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-slate-900">{entry.title}</p>
                    <VerificationBadge status={entry.verification_status} />
                  </div>
                  <p className="mt-1 text-slate-600">
                    {entry.start_date ? new Date(entry.start_date).toLocaleDateString() : 'Date TBD'}
                    {entry.end_date ? ` – ${new Date(entry.end_date).toLocaleDateString()}` : ''}
                  </p>
                  {entry.description && <p className="mt-1 text-slate-500">{entry.description}</p>}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ClipboardCheck className="h-4 w-4 text-amber-600" />
            Examinations &amp; IA Assessment Info
          </h2>
          <div className="mt-3 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
            KLE BCA Gokak conducts <strong>2 Internal Assessment (IA)</strong> examinations per
            semester and separate practical examinations (75% subject-wise attendance required).
          </div>
          {data.examinations.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Specific semester examination dates have not been published yet.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {data.examinations.map((ex) => (
                <div key={ex.id} className="rounded-xl border border-slate-200 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-slate-900">{ex.title}</p>
                    <VerificationBadge status={ex.verification_status} />
                  </div>
                  <p className="mt-1 text-slate-600">
                    {ex.exam_type}
                    {ex.exam_date ? ` · ${new Date(ex.exam_date).toLocaleDateString()}` : ''}
                    {ex.venue ? ` · ${ex.venue}` : ''}
                  </p>
                  <p className="mt-1 text-slate-500">{ex.content}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
