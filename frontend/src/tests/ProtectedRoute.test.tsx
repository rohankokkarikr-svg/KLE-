import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { PublicOnlyRoute } from '../components/auth/PublicOnlyRoute';
import type { AuthContextValue } from '../context/AuthContext';

const mockUseAuth = vi.fn<() => Partial<AuthContextValue>>();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('ProtectedRoute and PublicOnlyRoute', () => {
  it('redirects unauthenticated visitors to /login', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      userId: null,
      profile: null,
      role: null,
      isAuthenticated: false,
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/student/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route element={<ProtectedRoute allowedRoles={['student', 'admin']} />}>
            <Route path="/student/dashboard" element={<div>Student Dashboard</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
  });

  it('blocks student from /admin/* routes and redirects to /unauthorized', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      userId: 'stu-1',
      role: 'student',
      isAuthenticated: true,
      profile: {
        id: 'stu-1',
        email: 'student@kle.edu',
        full_name: 'Student One',
        role: 'student',
        usn: null,
        course_id: null,
        semester_number: 2,
        division: 'A',
        phone: null,
        preferred_study_time: 'evening',
        avatar_url: null,
        is_active: true,
        created_at: '',
        updated_at: '',
      },
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <Routes>
          <Route path="/unauthorized" element={<div>Unauthorized Access</div>} />
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin/dashboard" element={<div>Admin Console</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Unauthorized Access')).toBeInTheDocument();
  });

  it('allows admin to access /admin/dashboard', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      userId: 'adm-1',
      role: 'admin',
      isAuthenticated: true,
      profile: {
        id: 'adm-1',
        email: 'admin@klebcagokak.com',
        full_name: 'Prof. Prashant M. Kivati',
        role: 'admin',
        usn: null,
        course_id: null,
        semester_number: null,
        division: null,
        phone: null,
        preferred_study_time: 'morning',
        avatar_url: null,
        is_active: true,
        created_at: '',
        updated_at: '',
      },
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <Routes>
          <Route path="/unauthorized" element={<div>Unauthorized Access</div>} />
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin/dashboard" element={<div>Admin Console</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Admin Console')).toBeInTheDocument();
  });

  it('redirects authenticated student away from /login via PublicOnlyRoute', () => {
    mockUseAuth.mockReturnValue({
      loading: false,
      userId: 'stu-1',
      role: 'student',
      isAuthenticated: true,
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/student/dashboard" element={<div>Student Dashboard</div>} />
          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<div>Login Screen</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Student Dashboard')).toBeInTheDocument();
  });
});
