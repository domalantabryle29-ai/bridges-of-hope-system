import { useState } from 'react';
import { History, Search } from 'lucide-react';
import { useCollection } from '../lib/useCollection';
import { formatDate, formatTime } from '../lib/dates';
import { EmptyState, PageHeader, Spinner } from '../components/ui';
import { ROLE_LABELS, type ActivityEntry } from '../types';

type Kind = 'all' | 'change' | 'view' | 'signin';
const kindOf = (a: ActivityEntry): Kind => (a.action === 'Viewed resident' ? 'view' : a.action === 'Signed in' ? 'signin' : 'change');

export default function ActivityLog() {
  const { data, loading, error } = useCollection<ActivityEntry>('activity', 'at', 'desc', 500);
  const [kind, setKind] = useState<Kind>('all');
  const [who, setWho] = useState('');
  const [q, setQ] = useState('');

  const people = [...new Map(data.map((a) => [a.uid, a.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const text = q.trim().toLowerCase();
  const shown = data.filter(
    (a) => (kind === 'all' || kindOf(a) === kind) && (!who || a.uid === who) && (!text || `${a.action} ${a.target}`.toLowerCase().includes(text)),
  );
  const kinds: { key: Kind; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'change', label: 'Changes' },
    { key: 'view', label: 'Viewed residents' },
    { key: 'signin', label: 'Sign-ins' },
  ];

  return (
    <>
      <PageHeader title="Activity log" subtitle="Who did what, who opened which resident, and who signed in. Nobody can edit or delete it. Showing the latest 500." />
      <div className="chips" role="group" aria-label="Filter by kind">
        {kinds.map((k) => (
          <button key={k.key} className={kind === k.key ? 'chip active' : 'chip'} aria-pressed={kind === k.key} onClick={() => setKind(k.key)}>
            {k.label}
          </button>
        ))}
      </div>
      <div className="toolbar">
        <div className="search-wrap">
          <Search size={16} aria-hidden />
          <input className="search" placeholder="Search a resident or action…" aria-label="Search a resident or action" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select aria-label="Staff member" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="">All staff</option>
          {people.map(([uid, name]) => (
            <option key={uid} value={uid}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {error && <div className="error">{error}</div>}
      {loading ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <section className="card">
          <EmptyState icon={History} title="Nothing to show" text={data.length ? 'Try another filter.' : 'Activity appears here as staff use the system.'} />
        </section>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Staff</th>
                <th>Role</th>
                <th>Action</th>
                <th>Record</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <td className="nowrap">
                    {formatDate(a.at)} <span className="muted">{formatTime(a.at)}</span>
                  </td>
                  <td className="strong">{a.name}</td>
                  <td>{ROLE_LABELS[a.role] ?? a.role}</td>
                  <td>{a.action}</td>
                  <td>{a.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
