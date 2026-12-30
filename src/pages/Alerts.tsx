import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { logActivity } from '../lib/activity';
import { saveSetting } from '../lib/settings';
import { useAlerts } from '../lib/useAlerts';
import { EmptyState, PageHeader, Spinner } from '../components/ui';
import AlertRow from '../components/AlertRow';
import type { AlertItem } from '../types';

type Filter = 'all' | AlertItem['kind'];

export default function Alerts() {
  const { profile } = useAuth();
  const { alerts, leadDays, loading } = useAlerts();
  const [filter, setFilter] = useState<Filter>('all');
  if (!profile) return null;
  if (loading) return <Spinner />;

  const shown = filter === 'all' ? alerts : alerts.filter((a) => a.kind === filter);
  const count = (k: Filter) => (k === 'all' ? alerts.length : alerts.filter((a) => a.kind === k).length);

  const scope =
    profile.role === 'admin'
      ? 'everything'
      : profile.role === 'caseholder'
        ? 'your assigned residents, red flags and the calendar'
        : 'red flags and the calendar';

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'dueSoon', label: 'Due soon' },
    { key: 'redFlag', label: 'Red flag' },
    { key: 'event', label: 'Calendar' },
    { key: 'billing', label: 'Billing' },
    { key: 'stock', label: 'Low stock' },
  ];

  async function changeLead(days: number) {
    if (!profile) return;
    await saveSetting('reminders', { leadDays: days });
    await logActivity(profile, 'Changed the reminder days', `${days} days before the due date`);
  }

  return (
    <>
      <PageHeader
        title="Alerts"
        subtitle={`Showing ${scope}. Reminders start ${leadDays} day${leadDays === 1 ? '' : 's'} before the date.`}
        actions={
          profile.role === 'admin' && (
            <label className="inline-field">
              Start reminding
              <select value={leadDays} onChange={(e) => void changeLead(Number(e.target.value))}>
                {[1, 2, 3, 5, 7, 10, 14].map((n) => (
                  <option key={n} value={n}>
                    {n} day{n === 1 ? '' : 's'} before
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />

      {alerts.length > 0 && (
        <div className="chips" role="group" aria-label="Filter alerts">
          {filters.filter((f) => f.key === 'all' || count(f.key) > 0).map((f) => (
            <button
              key={f.key}
              className={filter === f.key ? 'chip active' : 'chip'}
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
            >
              {f.label} <span className="chip-count">{count(f.key)}</span>
            </button>
          ))}
        </div>
      )}

      <section className="card">
        {alerts.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            tone="success"
            title="All clear"
            text="No overdue or upcoming tasks and no red flags right now."
            actions={
              <Link to="/residents" className="btn small">
                Open residents
              </Link>
            }
          />
        ) : shown.length === 0 ? (
          <EmptyState icon={CheckCircle2} tone="success" title="Nothing in this group" text="Try another filter." />
        ) : (
          <div className="alert-list">
            {shown.map((a) => (
              <AlertRow key={a.key} alert={a} showDetail />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
