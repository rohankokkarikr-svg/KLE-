import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function UnauthorizedPage() {
  const { role, isAuthenticated } = useAuth();

  const homePath = !isAuthenticated
    ? '/login'
    : role === 'admin'
      ? '/admin/dashboard'
      : '/student/dashboard';

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4">
      <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-12 w-12 text-rose-600" />
        <h1 className="mt-4 text-2xl font-bold text-slate-900">Access Restricted</h1>
        <p className="mt-2 text-sm text-slate-600">
          You don&apos;t have permission to view this page with your current role (
          <strong>{role ?? 'guest'}</strong>).
        </p>
        <Link
          to={homePath}
          className="mt-6 inline-block rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Return to Authorized Dashboard
        </Link>
      </div>
    </div>
  );
}
