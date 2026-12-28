import type { ReactElement } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Residents from './pages/Residents';
import ResidentDetail from './pages/ResidentDetail';
import Alerts from './pages/Alerts';
import Visitors from './pages/Visitors';
import Reports from './pages/Reports';
import ActivityLog from './pages/ActivityLog';
import Staff from './pages/Staff';
import { canManageStaff, canViewActivity, canViewReports } from './lib/permissions';
import type { Role } from './types';

function Guard({ allow, children }: { allow?: (r: Role) => boolean; children: ReactElement }) {
  const { profile } = useAuth();
  if (!profile) return null;
  if (allow && !allow(profile.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { user, profile, profileError, loading, logout } = useAuth();

  if (loading) return <Spinner />;

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  // Signed in, but no staff profile or the account is switched off
  if (!profile || !profile.active) {
    return (
      <div className="login-wrap">
        <div className="card login-card">
          <h2>{profile?.pending ? 'Waiting for approval' : 'Account not ready'}</h2>
          <p className="muted">
            {!profile
              ? 'Your staff profile was not found. Ask the administrator to check your account.'
              : profile.pending
                ? 'Your account was created. An administrator needs to approve it before you can open the system. This page opens by itself once you are approved.'
                : 'Your account is turned off. Please contact the administrator.'}
          </p>
          {!profile && (
            <p className="muted" style={{ fontSize: 12 }}>
              Details: {profileError ? `could not read the profile (${profileError})` : 'no profile document for this account'} · project{' '}
              "{import.meta.env.VITE_FIREBASE_PROJECT_ID || 'not set'}" ({(import.meta.env.VITE_FIREBASE_PROJECT_ID || '').length} characters)
              <br />
              Signed in as {user?.email} (ID {user?.uid})
            </p>
          )}
          <button className="btn" onClick={logout}>
            Log out
          </button>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="residents" element={<Residents />} />
        <Route path="residents/:id" element={<ResidentDetail />} />
        <Route path="alerts" element={<Alerts />} />
        <Route path="visitors" element={<Visitors />} />
        <Route
          path="reports"
          element={
            <Guard allow={canViewReports}>
              <Reports />
            </Guard>
          }
        />
        <Route
          path="activity"
          element={
            <Guard allow={canViewActivity}>
              <ActivityLog />
            </Guard>
          }
        />
        <Route
          path="staff"
          element={
            <Guard allow={canManageStaff}>
              <Staff />
            </Guard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
