import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import collegeLogoImage from '../assets/kle-bca-gokak-logo.png';
import { useAuth } from '../context/AuthContext';

export function PublicLayout() {
  const { isAuthenticated, role } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  const dashboardHref = role === 'admin' ? '/admin/dashboard' : '/student/dashboard';

  return (
    <div className="min-h-screen flex flex-col bg-[#FDFBF7]">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <img
              src={collegeLogoImage}
              alt="KLE Society's College of BCA, Gokak Logo"
              className="h-10 w-auto object-contain"
            />
            <div className="hidden border-l border-slate-200 pl-3 sm:block">
              <span className="block text-sm font-extrabold tracking-tight text-[#083C80]">
                CAMPUS<span className="text-[#F27B13]">GENIE</span>
              </span>
              <span className="block text-[11px] font-medium text-slate-600">
                Education For All · Gokak
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 lg:flex">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `text-sm font-medium transition ${
                  isActive ? 'text-[#F27B13]' : 'text-slate-800 hover:text-[#F27B13]'
                }`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `text-sm font-medium transition ${
                  isActive ? 'text-[#F27B13]' : 'text-slate-800 hover:text-[#F27B13]'
                }`
              }
            >
              About
            </NavLink>
            <a
              href="/#program"
              className="text-sm font-medium text-slate-800 transition hover:text-[#F27B13]"
            >
              Program
            </a>
            <a
              href="/#admissions"
              className="text-sm font-medium text-slate-800 transition hover:text-[#F27B13]"
            >
              Admissions
            </a>
            <a
              href="/#student-life"
              className="text-sm font-medium text-slate-800 transition hover:text-[#F27B13]"
            >
              Studentlife
            </a>
            <a
              href="/#contact"
              className="text-sm font-medium text-slate-800 transition hover:text-[#F27B13]"
            >
              Contact
            </a>
          </nav>

          <div className="hidden items-center gap-3 lg:flex">
            {isAuthenticated ? (
              <Link
                to={dashboardHref}
                className="rounded-full bg-[#F27B13] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#dc6c0a]"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-full border border-slate-200 bg-slate-50 px-5 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="rounded-full bg-[#F27B13] px-6 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-[#dc6c0a]"
                >
                  Apply Now
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-4 lg:hidden">
            <div className="flex flex-col gap-3">
              <Link to="/" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-[#F27B13]">
                Home
              </Link>
              <Link to="/about" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-slate-800">
                About
              </Link>
              <a href="/#program" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-slate-800">
                Program
              </a>
              <a href="/#admissions" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-slate-800">
                Admissions
              </a>
              <a href="/#student-life" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-slate-800">
                Studentlife
              </a>
              <a href="/#contact" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-slate-800">
                Contact
              </a>
              {isAuthenticated ? (
                <Link
                  to={dashboardHref}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-full bg-[#F27B13] px-5 py-2.5 text-center text-sm font-semibold text-white"
                >
                  Open Dashboard
                </Link>
              ) : (
                <div className="mt-2 flex gap-3">
                  <Link
                    to="/login"
                    onClick={() => setMenuOpen(false)}
                    className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-center text-sm font-semibold text-slate-800"
                  >
                    Log In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMenuOpen(false)}
                    className="flex-1 rounded-full bg-[#F27B13] px-4 py-2 text-center text-sm font-semibold text-white"
                  >
                    Apply Now
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p>
            CampusGenie — KLE Society&apos;s College of BCA, Near Byalikata, Gokak (RCUB Affiliated)
          </p>
          <a
            href="https://klebcagokak.com/"
            target="_blank"
            rel="noreferrer"
            className="font-semibold text-[#083C80] hover:text-[#F27B13] hover:underline"
          >
            Official College Website (klebcagokak.com)
          </a>
        </div>
      </footer>
    </div>
  );
}
