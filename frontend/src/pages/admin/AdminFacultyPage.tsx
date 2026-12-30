import { Plus, Trash2, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type { FacultyMember } from '../../types';

export function AdminFacultyPage() {
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('Assistant Professor');
  const [qualification, setQualification] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [rolesText, setRolesText] = useState('');

  useEffect(() => {
    void apiRequest<{ faculty: FacultyMember[] }>('/admin/faculty')
      .then((res) => setFaculty(res.faculty))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load faculty.'))
      .finally(() => setLoading(false));
  }, []);

  const handleAddFaculty = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const special_roles = rolesText
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      const res = await apiRequest<{ member: FacultyMember }>('/admin/faculty', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          designation,
          qualification: qualification.trim() || null,
          email: email.trim() || '',
          phone: phone.trim() || null,
          special_roles,
          is_teaching: true,
          verification_status: 'VERIFIED_OFFICIAL',
          source_reference: 'Admin Faculty Directory Entry',
        }),
      });
      setFaculty((prev) => [...prev, res.member]);
      setFullName('');
      setQualification('');
      setEmail('');
      setPhone('');
      setRolesText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add faculty member.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/admin/faculty/${id}`, { method: 'DELETE' });
      setFaculty((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete faculty member.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Faculty Directory Management</h1>
        <p className="text-sm text-slate-600">
          Maintain verified KLE BCA Gokak faculty profiles, HOD, mentors, and placement
          coordinators.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleAddFaculty}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
      >
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Plus className="h-4 w-4 text-indigo-600" />
          Add Faculty Member
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            required
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
            placeholder="Designation"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={qualification}
            onChange={(e) => setQualification(e.target.value)}
            placeholder="Qualification (e.g., MCA, M.Sc.)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Official Email (optional)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Contact Number (optional)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={rolesText}
            onChange={(e) => setRolesText(e.target.value)}
            placeholder="Roles (comma-separated, e.g., HOD, Mentor)"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          Add Faculty Record
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Users className="h-4 w-4 text-indigo-600" />
          Faculty Directory ({faculty.length})
        </h2>
        {loading ? (
          <p className="mt-4 text-sm text-slate-500">Loading faculty...</p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {faculty.map((f) => (
              <div
                key={f.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{f.full_name}</span>
                    <span className="text-xs text-slate-600">{f.designation}</span>
                    <VerificationBadge status={f.verification_status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {[f.qualification, ...(f.special_roles ?? []), f.email, f.phone]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDelete(f.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
