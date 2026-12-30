import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/apiClient';

export function ProfilePage() {
  const { profile, refreshProfile } = useAuth();

  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [semesterNumber, setSemesterNumber] = useState(profile?.semester_number ?? 1);
  const [division, setDivision] = useState<'A' | 'B' | 'C'>(profile?.division ?? 'A');
  const [usn, setUsn] = useState(profile?.usn ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [preferredTime, setPreferredTime] = useState<'morning' | 'afternoon' | 'evening' | 'night'>(
    profile?.preferred_study_time ?? 'evening'
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    try {
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          full_name: fullName,
          semester_number: semesterNumber,
          division,
          usn: usn.trim() ? usn.trim().toUpperCase() : null,
          phone: phone.trim() ? phone.trim() : null,
          preferred_study_time: preferredTime,
        }),
      });
      await refreshProfile();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Student Profile</h1>
        <p className="text-sm text-slate-600">
          Update your academic details. Account role ({profile?.role}) is protected by Supabase RLS.
        </p>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        {saved && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            <CheckCircle2 className="h-4 w-4" />
            Profile saved successfully.
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-slate-700">Email</label>
          <input
            type="text"
            disabled
            value={profile?.email ?? ''}
            className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
          />
        </div>

        <div>
          <label htmlFor="profName" className="block text-sm font-medium text-slate-700">
            Full Name
          </label>
          <input
            id="profName"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="profSem" className="block text-sm font-medium text-slate-700">
              Semester
            </label>
            <select
              id="profSem"
              value={semesterNumber}
              onChange={(e) => setSemesterNumber(Number(e.target.value))}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {[1, 2, 3, 4, 5, 6].map((s) => (
                <option key={s} value={s}>
                  Semester {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="profDiv" className="block text-sm font-medium text-slate-700">
              Division
            </label>
            <select
              id="profDiv"
              value={division}
              onChange={(e) => setDivision(e.target.value as 'A' | 'B' | 'C')}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="A">Division A</option>
              <option value="B">Division B</option>
              <option value="C">Division C</option>
            </select>
          </div>

          <div>
            <label htmlFor="profStudy" className="block text-sm font-medium text-slate-700">
              Preferred Study Time
            </label>
            <select
              id="profStudy"
              value={preferredTime}
              onChange={(e) =>
                setPreferredTime(e.target.value as 'morning' | 'afternoon' | 'evening' | 'night')
              }
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              <option value="morning">Morning</option>
              <option value="afternoon">Afternoon</option>
              <option value="evening">Evening</option>
              <option value="night">Night</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="profUsn" className="block text-sm font-medium text-slate-700">
              USN
            </label>
            <input
              id="profUsn"
              type="text"
              value={usn}
              onChange={(e) => setUsn(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="profPhone" className="block text-sm font-medium text-slate-700">
              Phone
            </label>
            <input
              id="profPhone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Profile
        </button>
      </form>
    </div>
  );
}
