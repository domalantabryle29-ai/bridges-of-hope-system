import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { buildAlerts, DUE_SOON_DAYS } from '../lib/alerts';
import { EmptyState, PageHeader, Spinner } from '../components/ui';
import AlertRow from '../components/AlertRow';
import type { AlertItem, Resident } from '../types';

type Filter = 'all' | AlertItem['kind'];

export default function Alerts() {
  const { profile } = useAuth();
  const { data: residents, loading } = useCollection<Resident>('residents');
  const [filter, setFilter] = useState<Filter>('all');
  if (!profile) return null;
  if (loading) return <Spinner />;

  const alerts = buildAlerts(residents, profile);
  const shown = filter === 'all' ? alerts : alerts.filter((a) => a.kind === filter);
  const count = (k: Filter) => (k === 'all' ? alerts.length : alerts.filter((a) => a.kind === k).length);

  const scope =
    profile.role === 'admin'
      ? 'all residents'
      : profile.role === 'caseholder'
        ? 'your assigned residents, plus red flags'
        : 'red-flagged residents';

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'dueSoon', label: 'Due soon' },
    { key: 'redFlag', label: 'Red flag' },
  ];

  return (
    <>
      <PageHeader
        title="Alerts"
        subtitle={`Showing ${scope}. A milestone counts as due soon ${DUE_SOON_DAYS} days before its date.`}
      />

      {alerts.length > 0 && (
        <div className="chips" role="group" aria-label="Filter alerts">
          {filters.map((f) => (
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
