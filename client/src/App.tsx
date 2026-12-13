import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, Role, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import {
  ForgotPasswordPage,
  InviteRegisterPage,
  LandingPage,
  LoginPage,
  NotFoundPage,
  ResetPasswordPage,
  SocietyRegistrationPage,
  StaticInfoPage,
} from './pages/public/PublicPages';
import { DashboardPage } from './pages/shared/DashboardPage';
import {
  FlatsPage,
  MyFlatAndFamilyPage,
  OwnersPage,
  SocietyProfilePage,
  TenantsPage,
  WingPresidentsPage,
  WingsPage,
} from './pages/shared/WingsAndFlatsPages';
import { ApprovalsPage, FinancePage, MaintenancePage, ReportsPage } from './pages/shared/FinancePages';
import { AssetsPage, ComplaintsPage, ProjectsTasksPage, WorkersPage } from './pages/shared/OperationsPages';
import { AnnouncementsPage, DocumentsPage, EventsPage, MeetingsPage, VotingPage } from './pages/shared/CommunityPages';
import {
  AiAnalyticsPage,
  AiAssistantPage,
  AmenitiesPage,
  AuditLogsPage,
  EmergencyPage,
  MessagesPage,
  ParkingPage,
  SettingsPage,
  VisitorsPage,
} from './pages/shared/SmartFeaturesPages';
import './translations/i18n';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ allowedRoles, children }: { allowedRoles: Role[]; children: React.ReactNode }) {
  const { user, activeMembership, loading } = useAuth();
  if (loading) return <div className="p-10 text-center text-sm text-slate-500">Loading workspace...</div>;
  if (!user || !activeMembership) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(activeMembership.role)) {
    const redirect =
      activeMembership.role === 'MAIN_PRESIDENT'
        ? '/main-president'
        : activeMembership.role === 'WING_PRESIDENT'
          ? '/wing-president'
          : '/member';
    return <Navigate to={redirect} replace />;
  }
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Website Pages */}
      <Route path="/" element={<LandingPage />} />
      <Route
        path="/about"
        element={
          <StaticInfoPage
            title="About Smart Flat Management"
            sections={[
              {
                heading: 'Mission',
                body: 'Smart Flat Management modernizes residential housing societies with transparent accounting, strict role isolation, and multilingual AI tooling.',
              },
              {
                heading: 'Three-Module Architecture',
                body: 'Built exclusively around Main President, Wing President, and Flat Member modules without fragmented worker or guard logins.',
              },
            ]}
          />
        }
      />
      <Route
        path="/features"
        element={
          <StaticInfoPage
            title="Platform Features"
            sections={[
              {
                heading: 'Dynamic Hierarchy & Financial Ledger',
                body: 'Support unlimited wings, floors, and flats with integer-paise ledger tracking, automated maintenance billing, and high-value approval rules.',
              },
              {
                heading: 'AI Society Suite',
                body: 'Multilingual assistant (English, Gujarati, Hindi), Tesseract OCR bill scanner, complaint classification, budget forecasting, and smart search.',
              },
            ]}
          />
        }
      />
      <Route
        path="/how-it-works"
        element={
          <StaticInfoPage
            title="How It Works"
            sections={[
              {
                heading: '1. Onboard Society & Wings',
                body: 'Main President configures society profile and creates wings; the system provisions floors, flats, and wing operating accounts.',
              },
              {
                heading: '2. Assign Wing Presidents & Invite Residents',
                body: 'Wing Presidents manage owners, tenants, family members, complaints, and maintenance within their assigned wing.',
              },
              {
                heading: '3. Transparent Operations & AI Assistance',
                body: 'Residents pay maintenance, view published expenses, vote on resolutions, book amenities, and chat in real time.',
              },
            ]}
          />
        }
      />
      <Route
        path="/contact"
        element={
          <StaticInfoPage
            title="Contact & Support"
            sections={[
              {
                heading: 'Onboarding Support',
                body: 'Use the Society Registration Request form to submit your society details, or contact your society administrator for an invitation token.',
              },
            ]}
          />
        }
      />
      <Route
        path="/faq"
        element={
          <StaticInfoPage
            title="Frequently Asked Questions"
            sections={[
              {
                heading: 'Can a Wing President access another wing?',
                body: 'No. Wing-level isolation is enforced on every backend endpoint and database query.',
              },
              {
                heading: 'How are online payments verified?',
                body: 'Razorpay order creation, payment signatures, and webhooks are verified server-side. When Razorpay keys are absent, offline verification remains active.',
              },
            ]}
          />
        }
      />
      <Route
        path="/privacy"
        element={
          <StaticInfoPage
            title="Privacy Policy"
            sections={[
              {
                heading: 'Data Protection & Isolation',
                body: 'Personal tenant agreements, private complaints, and payment histories are strictly scoped and never exposed to unauthorized society members.',
              },
            ]}
          />
        }
      />
      <Route
        path="/terms"
        element={
          <StaticInfoPage
            title="Terms and Conditions"
            sections={[
              {
                heading: 'Governance & Emergency Notice',
                body: 'This platform facilitates internal society management and alerts; it does not replace official emergency services (112/100/101/108).',
              },
            ]}
          />
        }
      />
      <Route path="/register-society" element={<SocietyRegistrationPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/invite-register" element={<InviteRegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* MODULE 1: MAIN PRESIDENT */}
      <Route
        path="/main-president"
        element={
          <ProtectedRoute allowedRoles={['MAIN_PRESIDENT']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="society" element={<SocietyProfilePage />} />
        <Route path="wings" element={<WingsPage />} />
        <Route path="presidents" element={<WingPresidentsPage />} />
        <Route path="flats" element={<FlatsPage />} />
        <Route path="owners" element={<OwnersPage />} />
        <Route path="tenants" element={<TenantsPage />} />
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="finance" element={<FinancePage />} />
        <Route path="approvals" element={<ApprovalsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="complaints" element={<ComplaintsPage />} />
        <Route path="workers" element={<WorkersPage />} />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="projects" element={<ProjectsTasksPage />} />
        <Route path="tasks" element={<ProjectsTasksPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="voting" element={<VotingPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="parking" element={<ParkingPage />} />
        <Route path="amenities" element={<AmenitiesPage />} />
        <Route path="visitors" element={<VisitorsPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="ai-assistant" element={<AiAssistantPage />} />
        <Route path="ai-analytics" element={<AiAnalyticsPage />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* MODULE 2: WING PRESIDENT */}
      <Route
        path="/wing-president"
        element={
          <ProtectedRoute allowedRoles={['WING_PRESIDENT']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="flats" element={<FlatsPage />} />
        <Route path="owners" element={<OwnersPage />} />
        <Route path="tenants" element={<TenantsPage />} />
        <Route path="family" element={<MyFlatAndFamilyPage />} />
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="finance" element={<FinancePage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="complaints" element={<ComplaintsPage />} />
        <Route path="workers" element={<WorkersPage />} />
        <Route path="assets" element={<AssetsPage />} />
        <Route path="projects" element={<ProjectsTasksPage />} />
        <Route path="tasks" element={<ProjectsTasksPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="voting" element={<VotingPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="parking" element={<ParkingPage />} />
        <Route path="amenities" element={<AmenitiesPage />} />
        <Route path="visitors" element={<VisitorsPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="ai-assistant" element={<AiAssistantPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      {/* MODULE 3: FLAT MEMBER */}
      <Route
        path="/member"
        element={
          <ProtectedRoute allowedRoles={['FLAT_MEMBER']}>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="my-flat" element={<MyFlatAndFamilyPage />} />
        <Route path="family" element={<MyFlatAndFamilyPage />} />
        <Route path="vehicles" element={<ParkingPage />} />
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="expenses" element={<FinancePage />} />
        <Route path="complaints" element={<ComplaintsPage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="voting" element={<VotingPage />} />
        <Route path="announcements" element={<AnnouncementsPage />} />
        <Route path="parking" element={<ParkingPage />} />
        <Route path="amenities" element={<AmenitiesPage />} />
        <Route path="visitors" element={<VisitorsPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="ai-assistant" element={<AiAssistantPage />} />
        <Route path="emergency" element={<EmergencyPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
