import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import type { AppRole } from '../../types';

interface ProtectedRouteProps {
  allowedRoles?: AppRole[];
}

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { loading, userId, profile, signOut } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-white px-8 py-6 shadow-sm ring-1 ring-slate-200">
          <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
          <p className="text-sm font-medium text-slate-600">Verifying CampusGenie session...</p>
        </div>
      </div>
    );
  }

  if (!userId) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (profile && !profile.is_active) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-rose-200">
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-rose-600" />
          <h1 className="text-xl font-bold text-slate-900">Account Deactivated</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your CampusGenie account has been deactivated by an administrator. Please contact the
            KLE BCA Gokak college office for assistance.
          </p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (allowedRoles && (!profile || !allowedRoles.includes(profile.role))) {
    return <Navigate to="/unauthorized" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
