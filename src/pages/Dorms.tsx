import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, BedSingle, History, Move, Plus, Printer, Settings2 } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import ManageDorms from '../components/dorms/ManageDorms';
import MoveModal from '../components/dorms/MoveModal';
import { type Place } from '../components/BedPicker';
import { EmptyState, PageHeader, Spinner } from '../components/ui';
import { formatDate } from '../lib/dates';
import { dormOf, placeFields, useDorms } from '../lib/dorms';
import { canMoveBeds } from '../lib/permissions';
import { useCollection } from '../lib/useCollection';
import type { Bed, BedMove, Resident } from '../types';

/** Beds that share a label belong to the same bunk, so they are drawn stacked like the real thing. */
function byBunk(beds: Bed[]): Bed[][] {
  const map = new Map<string, Bed[]>();
  beds.forEach((b) => map.set(b.label, [...(map.get(b.label) ?? []), b]));
  return [...map.values()];
}

export default function Dorms() {
  const { profile } = useAuth();
  const { data: residents, loading } = useCollection<Resident>('residents');
  const { dorms, seniorAge, loading: dormsLoading } = useDorms();
  const [view, setView] = useState<'beds' | 'history'>('beds');
  const [moving, setMoving] = useState<{ resident?: Resident; start?: Place } | null>(null);
  const [managing, setManaging] = useState(false);

  const active = useMemo(() => residents.filter((r) => r.status === 'active'), [residents]);
  if (!profile) return null;
  if (loading || dormsLoading) return <Spinner />;

  const mayMove = canMoveBeds(profile.role);
  const openDorms = dorms.filter((d) => d.open || active.some((r) => dormOf(r, dorms)?.id === d.id));
  const beds = dorms.filter((d) => d.open).reduce((n, d) => n + d.beds.length, 0);
  const placed = active.filter((r) => dormOf(r, dorms)?.beds.some((b) => b.id === r.bedId)).length;
  const noBed = active.filter((r) => !dormOf(r, dorms)?.beds.some((b) => b.id === r.bedId));

  return (
    <>
      <PageHeader
        title="Dorms and beds"
        subtitle={`${placed} of ${beds} beds taken${noBed.length ? ` · ${noBed.length} resident${noBed.length === 1 ? '' : 's'} without a bed` : ''}`}
        actions={
          <>
            {profile.role === 'admin' && (
              <button className="btn" onClick={() => setManaging(true)}>
                <Settings2 size={16} aria-hidden /> Edit dorms
              </button>
            )}
            <Link className="btn" to="/print/dorms" target="_blank" rel="noopener">
              <Printer size={16} aria-hidden /> Print list
            </Link>
            {mayMove && (
              <button className="btn primary" onClick={() => setMoving({})}>
                <Move size={16} aria-hidden /> Move a resident
              </button>
            )}
          </>
        }
      />

      <div className="view-toggle" role="group" aria-label="View">
        <button className={view === 'beds' ? 'on' : undefined} aria-pressed={view === 'beds'} onClick={() => setView('beds')}>
          <BedDouble size={14} aria-hidden /> Beds
        </button>
        <button className={view === 'history' ? 'on' : undefined} aria-pressed={view === 'history'} onClick={() => setView('history')}>
          <History size={14} aria-hidden /> Move history
        </button>
      </div>

      {view === 'history' ? (
        <MoveHistory />
      ) : (
        <>
          {noBed.length > 0 && (
            <section className="card">
              <h2 className="card-title">Without a bed</h2>
              <ul className="plain-rows">
                {noBed.map((r) => (
                  <li key={r.id}>
                    <span className="grow">
                      <Link to={`/residents/${r.id}`} className="strong">
                        {r.fullName}
                      </Link>
                      <span className="muted small-text">
                        {r.sex}
                        {r.room ? ` · recorded as "${r.room}"` : ''}
                      </span>
                    </span>
                    {mayMove && (
                      <button className="btn small" onClick={() => setMoving({ resident: r })}>
                        Assign bed
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="dorm-grid">
            {openDorms.map((d) => {
              const people = active.filter((r) => dormOf(r, dorms)?.id === d.id);
              const taken = d.beds.filter((b) => people.some((r) => r.bedId === b.id)).length;
              return (
                <section key={d.id} className="card dorm">
                  <div className="card-head">
                    <h2 className="card-title">
                      {d.name}
                      {!d.open && <span className="tag"> Closed</span>}
                    </h2>
                    <span className="muted small-text">
                      {d.sex === 'Any' ? 'Anyone' : d.sex} · {taken}/{d.beds.length} taken
                    </span>
                  </div>
                  <div className="bunk-row">
                    {byBunk(d.beds).map((group) => (
                      <div key={group[0]!.id} className="bunk">
                        <span className="bunk-label">{group[0]!.label}</span>
                        {group.map((b) => {
                          const who = people.find((r) => r.bedId === b.id);
                          const level = b.position === 'Single' ? '' : b.position;
                          return who ? (
                            <div key={b.id} className="bed taken">
                              <small>{level}</small>
                              <Link to={`/residents/${who.id}`}>{who.fullName}</Link>
                              {mayMove && (
                                <button className="icon-btn" aria-label={`Move ${who.fullName}`} onClick={() => setMoving({ resident: who })}>
                                  <Move size={14} aria-hidden />
                                </button>
                              )}
                            </div>
                          ) : (
                            <div key={b.id} className="bed">
                              <small>{level}</small>
                              <span className="muted">Free</span>
                              {mayMove && d.open && (
                                <button
                                  className="icon-btn"
                                  aria-label={`Put someone in ${d.name}, ${b.label} ${level}`}
                                  onClick={() => setMoving({ start: placeFields(d, b) })}
                                >
                                  <Plus size={14} aria-hidden />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                    {d.beds.length === 0 && <p className="muted">No beds yet.</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}

      {moving && <MoveModal {...moving} residents={residents} onClose={() => setMoving(null)} />}
      {managing && <ManageDorms dorms={dorms} seniorAge={seniorAge} residents={residents} onClose={() => setManaging(false)} />}
    </>
  );
}

function MoveHistory() {
  const { data, loading, error } = useCollection<BedMove>('bedMoves', 'at', 'desc', 300);
  const [q, setQ] = useState('');
  if (loading) return <Spinner />;
  const shown = data.filter((m) => m.residentName.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div className="toolbar">
        <input aria-label="Search a resident" placeholder="Search a resident…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && <div className="error">{error}</div>}
      {shown.length === 0 ? (
        <section className="card">
          <EmptyState icon={BedSingle} title="No moves to show" text="Every bed change is kept here with its date and reason." />
        </section>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Resident</th>
                <th>From</th>
                <th>To</th>
                <th>Reason</th>
                <th>Recorded by</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((m) => (
                <tr key={m.id}>
                  <td>{formatDate(m.date)}</td>
                  <td className="strong">{m.residentName}</td>
                  <td>{m.from}</td>
                  <td>{m.to}</td>
                  <td>{m.reason}</td>
                  <td>{m.by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
