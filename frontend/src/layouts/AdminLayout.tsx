import {
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  FileUp,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Admin Overview', icon: LayoutDashboard },
  { to: '/admin/students', label: 'Student Management', icon: Users },
  { to: '/admin/documents', label: 'Document Management', icon: FileUp },
  { to: '/admin/knowledge-base', label: 'Knowledge Base', icon: BookOpen },
  { to: '/admin/verification', label: 'Verification Queue', icon: CheckCircle2 },
  { to: '/admin/events', label: 'Events Management', icon: Calendar },
  { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/admin/syllabus', label: 'Syllabus & Resources', icon: FileSpreadsheet },
  { to: '/admin/faculty', label: 'Faculty Directory', icon: UserCheck },
  { to: '/admin/college-info', label: 'College, Hostel & Bus', icon: Building2 },
  { to: '/admin/analytics', label: 'AI Usage Analytics', icon: BarChart3 },
];

export function AdminLayout() {
  const { profile, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-slate-200 bg-slate-900 text-slate-100 transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <Link to="/admin/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">CampusGenie Admin</p>
              <p className="text-[11px] text-slate-400">KLE BCA Gokak</p>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}

          <div className="pt-4">
            <Link
              to="/student/dashboard"
              className="flex items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3.5 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
            >
              <GraduationCap className="h-4 w-4" />
              Student View
            </Link>
          </div>
        </nav>

        <div className="border-t border-slate-800 p-4">
          <div className="mb-3 rounded-xl bg-slate-800/80 px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-white">
              {profile?.full_name ?? 'Administrator'}
            </p>
            <p className="truncate text-xs text-slate-400">{profile?.email}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-slate-900">Admin Console</span>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            ADMIN
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
