import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function PublicOnlyRoute() {
  const { loading, isAuthenticated, role } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-7 w-7 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (isAuthenticated) {
    const state = location.state as { from?: { pathname?: string } } | null;
    const requestedPath = state?.from?.pathname;
    if (requestedPath && requestedPath !== '/login' && requestedPath !== '/register') {
      return <Navigate to={requestedPath} replace />;
    }
    return <Navigate to={role === 'admin' ? '/admin/dashboard' : '/student/dashboard'} replace />;
  }

  return <Outlet />;
}
