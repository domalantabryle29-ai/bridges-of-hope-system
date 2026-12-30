import { useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  BedDouble,
  Bell,
  CalendarDays,
  DoorOpen,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Package,
  ReceiptText,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useAlerts } from '../lib/useAlerts';
import { forgetSignIn, logSignIn } from '../lib/activity';
import { canBill, canManageStaff, canViewActivity, canViewReports, canViewStock } from '../lib/permissions';
import { ROLE_LABELS } from '../types';
import { usingEmulator } from '../firebase';
import { LOGO_URL } from '../lib/assets';

interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
  show: boolean;
  badge?: number;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export default function Layout() {
  const { profile, logout } = useAuth();
  const { alerts } = useAlerts();
  const uid = profile?.uid;
  useEffect(() => {
    if (profile) void logSignIn(profile);
    // once per account, not on every profile change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);
  if (!profile) return null;

  const alertCount = alerts.length;

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: 'Overview',
      items: [
        { to: '/', label: 'Dashboard', Icon: LayoutDashboard, show: true },
        { to: '/alerts', label: 'Alerts', Icon: Bell, show: true, badge: alertCount },
        { to: '/calendar', label: 'Calendar', Icon: CalendarDays, show: true },
      ],
    },
    {
      title: 'Resident care',
      items: [
        { to: '/residents', label: 'Residents', Icon: Users, show: true },
        { to: '/dorms', label: 'Dorms and beds', Icon: BedDouble, show: true },
      ],
    },
    {
      title: 'Daily life',
      items: [{ to: '/visitors', label: 'Visitors', Icon: DoorOpen, show: true }],
    },
    {
      title: 'Management',
      items: [
        { to: '/billing', label: 'Billing', Icon: ReceiptText, show: canBill(profile.role) },
        { to: '/inventory', label: 'Facility stock', Icon: Package, show: canViewStock(profile.role) },
        { to: '/reports', label: 'Reports', Icon: BarChart3, show: canViewReports(profile.role) },
        { to: '/activity', label: 'Activity log', Icon: History, show: canViewActivity(profile.role) },
        { to: '/staff', label: 'Staff & access', Icon: KeyRound, show: canManageStaff(profile.role) },
      ],
    },
  ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <img src={LOGO_URL} alt="Bridges of Hope Bulacan" />
        </div>

        <nav aria-label="Main">
          {groups.map((g) => {
            const items = g.items.filter((i) => i.show);
            if (items.length === 0) return null;
            return (
              <div key={g.title} className="nav-group">
                <div className="nav-title">{g.title}</div>
                {items.map(({ to, label, Icon, badge }) => (
                  <NavLink key={to} to={to} end={to === '/'} className="nav-item">
                    <Icon size={18} aria-hidden />
                    <span className="nav-label">{label}</span>
                    {badge ? (
                      <span className="count" aria-label={`${badge} open`}>
                        {badge}
                      </span>
                    ) : null}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>

        <div className="profile">
          <div className="avatar" aria-hidden>
            {initials(profile.name)}
          </div>
          <div className="who">
            <strong title={profile.name}>{profile.name}</strong>
            <span>{ROLE_LABELS[profile.role]}</span>
          </div>
          <button className="icon-btn logout" onClick={() => {
              forgetSignIn();
              void logout();
            }} aria-label="Log out" title="Log out">
            <LogOut size={18} aria-hidden />
          </button>
        </div>
      </aside>

      <main className="content">
        {usingEmulator && <div className="banner">Using local emulator data (not the real database)</div>}
        <Outlet />
      </main>
    </div>
  );
}
