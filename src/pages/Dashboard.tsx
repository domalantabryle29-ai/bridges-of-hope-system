import { Link } from 'react-router-dom';
import { BellRing, CheckCircle2, CalendarDays, DoorOpen, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { useAlerts } from '../lib/useAlerts';
import { clock } from '../lib/dates';
import { canCreateResident } from '../lib/permissions';
import { daysBetween, formatTime, localDate, parseDate, today } from '../lib/dates';
import { EmptyState, PageHeader, Spinner } from '../components/ui';
import AlertRow from '../components/AlertRow';
import { TRACK_LABELS, residentTracks, type CalendarEvent, type Resident, type Track, type Visitor } from '../types';

export default function Dashboard() {
  const { profile } = useAuth();
  const { data: residents, loading } = useCollection<Resident>('residents');
  const { alerts } = useAlerts();
  const { data: events } = useCollection<CalendarEvent>('events');
  const { data: visitors } = useCollection<Visitor>('visitors', 'timeIn', 'desc', 200);
  if (!profile) return null;
  if (loading) return <Spinner />;

  const now = today();
  const active = residents.filter((r) => r.status === 'active');
  const discharged = residents.length - active.length;
  const recent = active
    .filter((r) => daysBetween(r.admissionDate, now) <= 30)
    .sort((a, b) => b.admissionDate.localeCompare(a.admissionDate));
  const coming = events
    .filter((e) => e.date >= now && daysBetween(now, e.date) <= 7)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const overdue = alerts.filter((a) => a.kind === 'overdue').length;
  const soon = alerts.filter((a) => a.kind === 'dueSoon').length;
  const flags = alerts.filter((a) => a.kind === 'redFlag').length;
  const others = alerts.length - overdue - soon - flags;
  const todaysVisitors = visitors.filter((v) => localDate(v.timeIn) === now);
  const inside = todaysVisitors.filter((v) => !v.timeOut).length;

  const tracks = (Object.keys(TRACK_LABELS) as Track[]).map((t) => ({
    label: TRACK_LABELS[t].split(' (')[0],
    value: active.filter((r) => residentTracks(r).includes(t)).length,
  }));
  const maxTrack = Math.max(1, ...tracks.map((t) => t.value));

  const longDate = new Date().toLocaleDateString('en-PH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <>
      <PageHeader
        title={`Welcome, ${profile.name.split(' ')[0]}`}
        subtitle={`${longDate} · ${alerts.length === 0 ? 'Nothing needs attention' : `${alerts.length} item${alerts.length === 1 ? '' : 's'} need attention`}`}
        actions={
          <>
            <Link to="/visitors?new=1" className="btn">
              <DoorOpen size={16} aria-hidden /> Check in visitor
            </Link>
            {canCreateResident(profile.role) && (
              <Link to="/residents/new" className="btn primary">
                <UserPlus size={16} aria-hidden /> New admission
              </Link>
            )}
          </>
        }
      />

      <div className="kpi-grid">
        <Kpi
          Icon={Users}
          label="Active residents"
          value={active.length}
          context={residents.length === 0 ? 'No residents on record yet' : `${discharged} discharged · ${residents.length} on record`}
        />
        <Kpi
          Icon={UserPlus}
          label="New admissions, 30 days"
          value={recent.length}
          context={recent.length ? `Latest: ${recent[0].fullName.replace(' (sample)', '')}` : 'None in the last 30 days'}
        />
        <Kpi
          Icon={BellRing}
          tone={alerts.length ? 'warning' : 'success'}
          label="Open alerts"
          value={alerts.length}
          context={
            alerts.length
              ? [`${overdue} overdue`, `${soon} due soon`, flags && `${flags} flagged`, others && `${others} other`].filter(Boolean).join(' · ')
              : 'All clear'
          }
        />
        <Kpi
          Icon={DoorOpen}
          label="Visitors today"
          value={todaysVisitors.length}
          context={todaysVisitors.length ? `${inside} still inside` : 'None checked in yet'}
        />
      </div>

      <div className="dash-grid">
        <section className="card panel">
          <div className="card-head">
            <h2>Needs attention</h2>
            <Link to="/alerts" className="text-link">
              View all
            </Link>
          </div>
          {alerts.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              tone="success"
              title="All clear"
              text="No overdue or upcoming tasks and no red flags."
              actions={
                <Link to="/residents" className="btn small">
                  Open residents
                </Link>
              }
            />
          ) : (
            <div className="alert-list">
              {alerts.slice(0, 9).map((a) => (
                <AlertRow key={a.key} alert={a} />
              ))}
            </div>
          )}
        </section>

        <div className="stack">
          <section className="card panel">
            <div className="card-head">
              <h2>Next 7 days</h2>
              <Link to="/calendar" className="text-link">
                Open calendar
              </Link>
            </div>
            {coming.length === 0 ? (
              <EmptyState icon={CalendarDays} title="Nothing scheduled" text="Meetings and seminars added to the calendar show here." />
            ) : (
              <ul className="list">
                {coming.slice(0, 5).map((e) => (
                  <li key={e.id}>
                    <div className="grow">
                      <Link to={`/calendar?date=${e.date}`} className="strong">
                        {e.title}
                      </Link>
                      <span className="muted small-text block">{[e.type, e.residentName].filter(Boolean).join(' · ')}</span>
                    </div>
                    <span className="tag info">
                      {e.date === now ? 'Today' : parseDate(e.date).toLocaleDateString('en-PH', { weekday: 'short', day: 'numeric', month: 'short' })}
                      {e.start && `, ${clock(e.start)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card panel">
            <div className="card-head">
              <h2>Today&apos;s visitors</h2>
              <Link to="/visitors" className="text-link">
                Open log
              </Link>
            </div>
            {todaysVisitors.length === 0 ? (
              <EmptyState
                icon={DoorOpen}
                title="No visitors yet today"
                text="Log each visit as it happens so the record stays complete."
                actions={
                  <Link to="/visitors?new=1" className="btn primary small">
                    <DoorOpen size={14} aria-hidden /> Check in a visitor
                  </Link>
                }
              />
            ) : (
              <ul className="list">
                {todaysVisitors.slice(0, 5).map((v) => (
                  <li key={v.id}>
                    <div className="grow">
                      <strong>{v.visitorName}</strong>
                      <span className="muted"> to {v.residentName}</span>
                    </div>
                    <span className={`tag ${v.timeOut ? 'neutral' : 'warning'}`}>
                      {v.timeOut ? `Out ${formatTime(v.timeOut)}` : `Inside since ${formatTime(v.timeIn)}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card panel">
            <div className="card-head">
              <h2>Residents by program</h2>
              <Link to="/residents" className="text-link">
                View
              </Link>
            </div>
            {active.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No active residents"
                text="The program mix appears after the first admission."
                actions={
                  canCreateResident(profile.role) ? (
                    <Link to="/residents/new" className="btn primary small">
                      <UserPlus size={14} aria-hidden /> New admission
                    </Link>
                  ) : undefined
                }
              />
            ) : (
              <div className="bars">
                {tracks.map((t) => (
                  <div key={t.label} className="bar-row">
                    <span className="bar-label">{t.label}</span>
                    <div className="bar">
                      <div style={{ width: `${(t.value / maxTrack) * 100}%` }} />
                    </div>
                    <span className="bar-value">{t.value}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}

function Kpi({
  Icon,
  label,
  value,
  context,
  tone = 'brand',
}: {
  Icon: LucideIcon;
  label: string;
  value: number;
  context: string;
  tone?: 'brand' | 'warning' | 'success';
}) {
  return (
    <div className="card kpi">
      <div className="kpi-top">
        <span className={`kpi-icon ${tone}`}>
          <Icon size={18} aria-hidden />
        </span>
        <span className="kpi-label">{label}</span>
      </div>
      <strong className="kpi-value">{value}</strong>
      <span className="kpi-context">{context}</span>
    </div>
  );
}
