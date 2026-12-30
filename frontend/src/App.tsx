import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { PublicOnlyRoute } from './components/auth/PublicOnlyRoute';
import { AuthProvider } from './context/AuthContext';
import { AdminLayout } from './layouts/AdminLayout';
import { PublicLayout } from './layouts/PublicLayout';
import { StudentLayout } from './layouts/StudentLayout';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage';
import { AdminCollegeInfoPage } from './pages/admin/AdminCollegeInfoPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminDocumentsPage } from './pages/admin/AdminDocumentsPage';
import { AdminEventsPage } from './pages/admin/AdminEventsPage';
import { AdminFacultyPage } from './pages/admin/AdminFacultyPage';
import { AdminKnowledgeBasePage } from './pages/admin/AdminKnowledgeBasePage';
import { AdminStudentsPage } from './pages/admin/AdminStudentsPage';
import { AdminSyllabusPage } from './pages/admin/AdminSyllabusPage';
import { AdminVerificationPage } from './pages/admin/AdminVerificationPage';
import { AboutPage } from './pages/public/AboutPage';
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage';
import { LandingPage } from './pages/public/LandingPage';
import { LoginPage } from './pages/public/LoginPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { ResetPasswordPage } from './pages/public/ResetPasswordPage';
import { UnauthorizedPage } from './pages/public/UnauthorizedPage';
import { AcademicResourcesPage } from './pages/student/AcademicResourcesPage';
import { CampusEventsPage } from './pages/student/CampusEventsPage';
import { ChatHistoryPage } from './pages/student/ChatHistoryPage';
import { ChatPage } from './pages/student/ChatPage';
import { CollegeFacilitiesPage } from './pages/student/CollegeFacilitiesPage';
import { KnowledgePage } from './pages/student/KnowledgePage';
import { ProfilePage } from './pages/student/ProfilePage';
import { SettingsPage } from './pages/student/SettingsPage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { StudyPlannerPage } from './pages/student/StudyPlannerPage';
import { WeeklyTimetablePage } from './pages/student/WeeklyTimetablePage';

export function AppRoutes() {
  return (
    <Routes>
      {/* Public pages */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Auth pages hidden when already signed in */}
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
      </Route>

      {/* Protected Student area (students, admins, and future faculty can view) */}
      <Route element={<ProtectedRoute allowedRoles={['student', 'admin', 'faculty']} />}>
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<Navigate to="/student/dashboard" replace />} />
          <Route path="dashboard" element={<StudentDashboardPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="chat/:id" element={<ChatPage />} />
          <Route path="history" element={<ChatHistoryPage />} />
          <Route path="knowledge" element={<KnowledgePage />} />
          <Route path="events" element={<CampusEventsPage />} />
          <Route path="resources" element={<AcademicResourcesPage />} />
          <Route path="facilities" element={<CollegeFacilitiesPage />} />
          <Route path="study-planner" element={<StudyPlannerPage />} />
          <Route path="study-planner/:id" element={<WeeklyTimetablePage />} />
          <Route path="timetable" element={<WeeklyTimetablePage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>

      {/* Strictly Protected Admin Console */}
      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="students" element={<AdminStudentsPage />} />
          <Route path="documents" element={<AdminDocumentsPage />} />
          <Route path="knowledge-base" element={<AdminKnowledgeBasePage />} />
          <Route path="verification" element={<AdminVerificationPage />} />
          <Route path="events" element={<AdminEventsPage />} />
          <Route path="announcements" element={<AdminAnnouncementsPage />} />
          <Route path="syllabus" element={<AdminSyllabusPage />} />
          <Route path="faculty" element={<AdminFacultyPage />} />
          <Route path="college-info" element={<AdminCollegeInfoPage />} />
          <Route path="hostel" element={<AdminCollegeInfoPage defaultTab="hostel" />} />
          <Route path="transport" element={<AdminCollegeInfoPage defaultTab="transport" />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
