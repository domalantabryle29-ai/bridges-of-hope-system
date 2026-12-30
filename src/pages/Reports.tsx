import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { addDays, daysBetween, localDate, toISODate, today } from '../lib/dates';
import { logActivity } from '../lib/activity';
import { PageHeader, Spinner } from '../components/ui';
import { TRACK_LABELS, residentTracks, type Resident, type Track, type Visitor } from '../types';

export default function Reports() {
  const { profile } = useAuth();
  const { data: residents, loading } = useCollection<Resident>('residents');
  const { data: visitors } = useCollection<Visitor>('visitors', 'timeIn', 'desc', 500);
  if (!profile) return null;
  if (loading) return <Spinner />;

  const now = today();
  const active = residents.filter((r) => r.status === 'active');
  const discharged = residents.filter((r) => r.status === 'discharged');

  const byTrack = (Object.keys(TRACK_LABELS) as Track[]).map((t) => ({
    label: TRACK_LABELS[t].split(' (')[0],
    value: active.filter((r) => residentTracks(r).includes(t)).length,
  }));

  const overdue = active.flatMap((r) =>
    r.milestones.filter((m) => !m.done && m.dueDate < now).map((m) => ({ r, m, days: daysBetween(m.dueDate, now) })),
  );

  const last7 = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6));
  const visitsPerDay = last7.map((d) => ({
    label: d.slice(5),
    value: visitors.filter((v) => localDate(v.timeIn) === d).length,
  }));

  const totalMilestones = active.reduce((n, r) => n + r.milestones.length, 0);
  const doneMilestones = active.reduce((n, r) => n + r.milestones.filter((m) => m.done).length, 0);
  const completion = totalMilestones ? Math.round((doneMilestones / totalMilestones) * 100) : 0;

  const rooms = new Set(active.map((r) => r.room.trim()).filter(Boolean));

  function exportCsv() {
    if (!profile) return;
    const header = ['Name', 'Track', 'Concern', 'Room', 'Admission date', 'Status', 'Milestones done', 'Milestones total'];
    const rows = residents.map((r) => [
      r.fullName,
      residentTracks(r).map((t) => TRACK_LABELS[t]).join(' + '),
      r.addiction,
      r.room,
      r.admissionDate,
      r.status,
      String(r.milestones.filter((m) => m.done).length),
      String(r.milestones.length),
    ]);
    const csv = [header, ...rows].map((row) => row.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `residents-${toISODate(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    void logActivity(profile, 'Exported residents report', 'CSV');
  }

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Summary of residents, program progress and visitors."
        actions={
          <button className="btn" onClick={exportCsv}>
            Export residents (CSV)
          </button>
        }
      />

      <div className="stat-grid">
        <Stat label="Active residents" value={String(active.length)} />
        <Stat label="Discharged" value={String(discharged.length)} />
        <Stat label="Milestone completion" value={`${completion}%`} />
        <Stat label="Rooms in use" value={String(rooms.size)} />
      </div>

      <div className="two-col">
        <section className="card">
          <h3>Active residents per track</h3>
          <Bars rows={byTrack} />
        </section>
        <section className="card">
          <h3>Visitors, last 7 days</h3>
          <Bars rows={visitsPerDay} />
        </section>
      </div>

      <section className="card">
        <h3>Overdue tasks ({overdue.length})</h3>
        {overdue.length === 0 ? (
          <p className="muted">Nothing overdue.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Resident</th>
                  <th>Task</th>
                  <th>Due</th>
                  <th>Days overdue</th>
                </tr>
              </thead>
              <tbody>
                {overdue
                  .sort((a, b) => b.days - a.days)
                  .map(({ r, m, days }) => (
                    <tr key={`${r.id}-${m.id}`}>
                      <td className="strong">{r.fullName}</td>
                      <td>{m.title}</td>
                      <td>{m.dueDate}</td>
                      <td>
                        <span className="pill red">{days}</span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card stat">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

function Bars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bars">
      {rows.map((r) => (
        <div key={r.label} className="bar-row">
          <span className="bar-label">{r.label}</span>
          <div className="bar">
            <div style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span className="bar-value">{r.value}</span>
        </div>
      ))}
    </div>
  );
}
