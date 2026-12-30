import { Building2, Bus, Home, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { VerificationBadge } from '../../components/common/VerificationBadge';
import { apiRequest } from '../../services/apiClient';
import type {
  CollegeProfileData,
  HostelInformation,
  TransportRoute,
  VerificationStatus,
} from '../../types';

interface Props {
  defaultTab?: 'profile' | 'hostel' | 'transport';
}

export function AdminCollegeInfoPage({ defaultTab = 'profile' }: Props) {
  const [tab, setTab] = useState<'profile' | 'hostel' | 'transport'>(defaultTab);
  const [profile, setProfile] = useState<CollegeProfileData | null>(null);
  const [hostel, setHostel] = useState<HostelInformation | null>(null);
  const [routes, setRoutes] = useState<TransportRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [principalName, setPrincipalName] = useState('');
  const [address, setAddress] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');

  const [hostelFee, setHostelFee] = useState('5000');
  const [curfewTimings, setCurfewTimings] = useState('');
  const [wardenName, setWardenName] = useState('');
  const [wardenContact, setWardenContact] = useState('');
  const [hostelStatus, setHostelStatus] = useState<VerificationStatus>('USER_REPORTED');

  const [routeName, setRouteName] = useState('');
  const [areaCovered, setAreaCovered] = useState('Gokak');
  const [morningPickup, setMorningPickup] = useState('8:30 AM');
  const [afternoonDrop, setAfternoonDrop] = useState('1:45 PM');
  const [pickupPointsText, setPickupPointsText] = useState('');
  const [feeInfo, setFeeInfo] = useState('Free for students (USER_REPORTED)');

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const [colRes, facRes] = await Promise.all([
          apiRequest<{ collegeProfile: CollegeProfileData }>('/college'),
          apiRequest<{
            hostelInformation: HostelInformation[];
            transportRoutes: TransportRoute[];
          }>('/college/facilities'),
        ]);
        if (colRes.collegeProfile) {
          setProfile(colRes.collegeProfile);
          setPrincipalName(colRes.collegeProfile.principal_name);
          setAddress(colRes.collegeProfile.address);
          setWebsiteUrl(colRes.collegeProfile.website_url);
        }
        if (facRes.hostelInformation?.[0]) {
          const h = facRes.hostelInformation[0];
          setHostel(h);
          setHostelFee(String(h.annual_fee_inr ?? 5000));
          setCurfewTimings(h.curfew_timings);
          setWardenName(h.warden_name ?? '');
          setWardenContact(h.warden_contact ?? '');
          setHostelStatus(h.verification_status);
        }
        setRoutes(facRes.transportRoutes ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load college settings.');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ collegeProfile: CollegeProfileData }>(
        `/admin/college-profile/${profile.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            principal_name: principalName,
            address,
            website_url: websiteUrl,
          }),
        }
      );
      setProfile(res.collegeProfile);
      setStatusMsg('Official college profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update college profile.');
    }
  };

  const handleSaveHostel = async (e: FormEvent) => {
    e.preventDefault();
    if (!hostel) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{ hostel: HostelInformation }>(`/admin/hostel/${hostel.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          annual_fee_inr: Number(hostelFee),
          curfew_timings: curfewTimings,
          warden_name: wardenName.trim() || null,
          warden_contact: wardenContact.trim() || null,
          verification_status: hostelStatus,
        }),
      });
      setHostel(res.hostel);
      setStatusMsg('Hostel information updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update hostel information.');
    }
  };

  const handleAddRoute = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      const pickup_points = pickupPointsText
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const res = await apiRequest<{ route: TransportRoute }>('/admin/transport', {
        method: 'POST',
        body: JSON.stringify({
          route_name: routeName,
          area_covered: areaCovered,
          morning_pickup_time: morningPickup,
          afternoon_drop_time: afternoonDrop,
          pickup_points,
          fee_info: feeInfo,
          contact_info: 'College Office',
          verification_status: 'VERIFIED_OFFICIAL',
        }),
      });
      setRoutes((prev) => [...prev, res.route]);
      setRouteName('');
      setPickupPointsText('');
      setStatusMsg('Transport route added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add route.');
    }
  };

  const handleDeleteRoute = async (id: string) => {
    try {
      await apiRequest(`/admin/transport/${id}`, { method: 'DELETE' });
      setRoutes((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete route.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          College Info, Hostel &amp; Transport Management
        </h1>
        <p className="text-sm text-slate-600">
          Update official institution details and verify hostel/transportation records.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'profile'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" /> College Profile
        </button>
        <button
          type="button"
          onClick={() => setTab('hostel')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'hostel'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700'
          }`}
        >
          <Home className="h-3.5 w-3.5" /> Girls&apos; Hostel
        </button>
        <button
          type="button"
          onClick={() => setTab('transport')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'transport'
              ? 'bg-indigo-600 text-white'
              : 'border border-slate-300 bg-white text-slate-700'
          }`}
        >
          <Bus className="h-3.5 w-3.5" /> Transportation
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading records...</p>
      ) : tab === 'profile' && profile ? (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{profile.college_name}</h2>
            <VerificationBadge status={profile.verification_status} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Principal Name</label>
              <input
                type="text"
                required
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Website URL</label>
              <input
                type="url"
                required
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Address</label>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Save Official Profile
          </button>
        </form>
      ) : tab === 'hostel' && hostel ? (
        <form
          onSubmit={handleSaveHostel}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{hostel.hostel_name}</h2>
            <VerificationBadge status={hostelStatus} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Annual Fee (INR)</label>
              <input
                type="number"
                value={hostelFee}
                onChange={(e) => setHostelFee(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Verification Status
              </label>
              <select
                value={hostelStatus}
                onChange={(e) => setHostelStatus(e.target.value as VerificationStatus)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="USER_REPORTED">USER_REPORTED</option>
                <option value="VERIFIED_OFFICIAL">VERIFIED_OFFICIAL</option>
                <option value="PENDING_VERIFICATION">PENDING_VERIFICATION</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Warden Name</label>
              <input
                type="text"
                value={wardenName}
                onChange={(e) => setWardenName(e.target.value)}
                placeholder="Pending official collection"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Warden Contact</label>
              <input
                type="text"
                value={wardenContact}
                onChange={(e) => setWardenContact(e.target.value)}
                placeholder="Phone / office extension"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Curfew Timings</label>
            <input
              type="text"
              value={curfewTimings}
              onChange={(e) => setCurfewTimings(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Update Hostel Information
          </button>
        </form>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleAddRoute}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
          >
            <h2 className="text-base font-bold text-slate-900">Add Bus Route</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <input
                type="text"
                required
                value={routeName}
                onChange={(e) => setRouteName(e.target.value)}
                placeholder="Route Name"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={areaCovered}
                onChange={(e) => setAreaCovered(e.target.value)}
                placeholder="Coverage Area"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={morningPickup}
                onChange={(e) => setMorningPickup(e.target.value)}
                placeholder="Morning Pickup"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={afternoonDrop}
                onChange={(e) => setAfternoonDrop(e.target.value)}
                placeholder="Afternoon Drop"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={pickupPointsText}
                onChange={(e) => setPickupPointsText(e.target.value)}
                placeholder="Pickup points (comma-separated)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={feeInfo}
                onChange={(e) => setFeeInfo(e.target.value)}
                placeholder="Fee Info"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Add Route
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Active Routes ({routes.length})</h3>
            {routes.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{r.route_name}</span>
                    <VerificationBadge status={r.verification_status} />
                  </div>
                  <p className="text-slate-500">
                    {r.morning_pickup_time} / {r.afternoon_drop_time} · {r.area_covered}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteRoute(r.id)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
