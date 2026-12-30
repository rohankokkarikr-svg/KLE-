import { BookOpen, FilePlus2, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type { AcademicResource, SubjectItem } from '../../types';

export function AdminSyllabusPage() {
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [resources, setResources] = useState<AcademicResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [semesterNumber, setSemesterNumber] = useState(1);
  const [subjectCode, setSubjectCode] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [subjectType, setSubjectType] = useState<
    'theory' | 'practical' | 'language' | 'elective' | 'project'
  >('theory');
  const [credits, setCredits] = useState(4);
  const [unitsText, setUnitsText] = useState('');

  const [resTitle, setResTitle] = useState('');
  const [resType, setResType] = useState<
    'syllabus' | 'question_paper' | 'notes' | 'lab_manual' | 'reference'
  >('question_paper');
  const [resSem, setResSem] = useState<string>('1');
  const [resDesc, setResDesc] = useState('');
  const [resUrl, setResUrl] = useState('');

  useEffect(() => {
    void apiRequest<{ subjects: SubjectItem[]; resources: AcademicResource[] }>(
      '/college/academic-information'
    )
      .then((res) => {
        setSubjects(res.subjects);
        setResources(res.resources);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load syllabus data.'))
      .finally(() => setLoading(false));
  }, []);

  const handleAddSubject = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const units = unitsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const res = await apiRequest<{ subject: SubjectItem }>('/admin/subjects', {
        method: 'POST',
        body: JSON.stringify({
          semester_number: semesterNumber,
          subject_code: subjectCode,
          subject_name: subjectName,
          subject_type: subjectType,
          credits,
          units,
        }),
      });
      setSubjects((prev) => [
        ...prev,
        { ...res.subject, semesters: { semester_number: semesterNumber, title: `Sem ${semesterNumber}` } },
      ]);
      setSubjectCode('');
      setSubjectName('');
      setUnitsText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create subject.');
    }
  };

  const handleDeleteSubject = async (id: string) => {
    try {
      await apiRequest(`/admin/subjects/${id}`, { method: 'DELETE' });
      setSubjects((prev) => prev.filter((s) => s.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete subject.');
    }
  };

  const handleAddResource = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<{ resource: AcademicResource }>('/admin/resources', {
        method: 'POST',
        body: JSON.stringify({
          semester_number: resSem ? Number(resSem) : null,
          resource_type: resType,
          title: resTitle,
          description: resDesc,
          external_url: resUrl.trim() || '',
        }),
      });
      setResources((prev) => [res.resource, ...prev]);
      setResTitle('');
      setResDesc('');
      setResUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add academic resource.');
    }
  };

  const handleDeleteResource = async (id: string) => {
    try {
      await apiRequest(`/admin/resources/${id}`, { method: 'DELETE' });
      setResources((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete resource.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Syllabus &amp; Academic Resources Management
          </h1>
          <p className="text-sm text-slate-600">
            Manage RCUB SEP BCA subjects, units, and downloadable resources (or upload PDFs in
            Document Management).
          </p>
        </div>
        <Link
          to="/admin/documents"
          className="self-start rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Upload Syllabus PDF →
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleAddSubject}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <BookOpen className="h-4 w-4 text-indigo-600" />
            Add BCA Subject
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={semesterNumber}
              onChange={(e) => setSemesterNumber(Number(e.target.value))}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  Semester {n}
                </option>
              ))}
            </select>
            <select
              value={subjectType}
              onChange={(e) =>
                setSubjectType(
                  e.target.value as 'theory' | 'practical' | 'language' | 'elective' | 'project'
                )
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm capitalize"
            >
              <option value="theory">Theory</option>
              <option value="practical">Practical</option>
              <option value="language">Language</option>
              <option value="elective">Elective</option>
              <option value="project">Project</option>
            </select>
            <input
              type="text"
              required
              value={subjectCode}
              onChange={(e) => setSubjectCode(e.target.value)}
              placeholder="Code (e.g., BCA301)"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={1}
              max={12}
              value={credits}
              onChange={(e) => setCredits(Number(e.target.value))}
              placeholder="Credits"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="text"
            required
            value={subjectName}
            onChange={(e) => setSubjectName(e.target.value)}
            placeholder="Subject Name"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            value={unitsText}
            onChange={(e) => setUnitsText(e.target.value)}
            placeholder="Optional units (one per line)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Add Subject
          </button>
        </form>

        <form
          onSubmit={handleAddResource}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <FilePlus2 className="h-4 w-4 text-emerald-600" />
            Add Academic Resource Link
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={resType}
              onChange={(e) =>
                setResType(
                  e.target.value as
                    | 'syllabus'
                    | 'question_paper'
                    | 'notes'
                    | 'lab_manual'
                    | 'reference'
                )
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="syllabus">Syllabus</option>
              <option value="question_paper">Question Paper</option>
              <option value="notes">Notes</option>
              <option value="lab_manual">Lab Manual</option>
              <option value="reference">Reference</option>
            </select>
            <select
              value={resSem}
              onChange={(e) => setResSem(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All Semesters</option>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  Semester {n}
                </option>
              ))}
            </select>
          </div>
          <input
            type="text"
            required
            value={resTitle}
            onChange={(e) => setResTitle(e.target.value)}
            placeholder="Resource Title"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="url"
            value={resUrl}
            onChange={(e) => setResUrl(e.target.value)}
            placeholder="URL (https://...)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            required
            value={resDesc}
            onChange={(e) => setResDesc(e.target.value)}
            placeholder="Short description..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Add Resource
          </button>
        </form>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Subjects ({subjects.length})</h3>
          {loading ? (
            <p className="mt-3 text-xs text-slate-500">Loading...</p>
          ) : (
            <div className="mt-3 space-y-2">
              {subjects.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-slate-900">
                      {s.subject_code} · {s.subject_name}
                    </p>
                    <p className="text-slate-500">
                      Sem {s.semesters?.semester_number ?? s.semester_number ?? '-'} ·{' '}
                      {s.subject_type}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteSubject(s.id)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Resources ({resources.length})</h3>
          {loading ? (
            <p className="mt-3 text-xs text-slate-500">Loading...</p>
          ) : (
            <div className="mt-3 space-y-2">
              {resources.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-slate-900">{r.title}</p>
                      <VerificationBadge status={r.verification_status} />
                    </div>
                    <p className="text-slate-500">{r.resource_type}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteResource(r.id)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
