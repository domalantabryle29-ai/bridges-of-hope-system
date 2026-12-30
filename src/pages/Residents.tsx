import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flag, Search, UserPlus, Users } from 'lucide-react';
import { movePrivateDetails, needsMove } from '../lib/privateDetails';
import { placeText } from '../lib/dorms';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { canCreateResident } from '../lib/permissions';
import { usingEmulator } from '../firebase';
import { seedDemoRecords, seedResidents } from '../lib/seed';
import { logActivity } from '../lib/activity';
import { daysBetween, formatDate, today } from '../lib/dates';
import { EmptyState, PageHeader, Spinner } from '../components/ui';
import { TRACK_LABELS, residentTracks, type Resident, type StaffUser, type Track } from '../types';

export default function Residents() {
  const { profile } = useAuth();
  const { data: residents, loading, error } = useCollection<Resident>('residents', 'fullName');
  const { data: staff } = useCollection<StaffUser>('users');
  const [search, setSearch] = useState('');
  const [track, setTrack] = useState<'all' | Track>('all');
  const [status, setStatus] = useState<'active' | 'discharged' | 'all'>('active');
  const [mineOnly, setMineOnly] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedNote, setSeedNote] = useState('');

  const caseholderName = (uid: string) => staff.find((s) => s.uid === uid)?.name ?? '-';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return residents.filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (track === 'all' || residentTracks(r).includes(track)) &&
        (!mineOnly || r.caseholderId === profile?.uid) &&
        (!q || r.fullName.toLowerCase().includes(q) || placeText(r).toLowerCase().includes(q) || (r.addiction ?? '').toLowerCase().includes(q)),
    );
  }, [residents, search, track, status, mineOnly, profile?.uid]);

  // One time only: older records kept legal and medical text where every staff role could read it.
  const moving = useRef(false);
  const isAdmin = profile?.role === 'admin';
  useEffect(() => {
    const old = isAdmin ? residents.filter(needsMove) : [];
    if (!old.length || moving.current) return;
    moving.current = true;
    void (async () => {
      try {
        for (const r of old) await movePrivateDetails(r);
        if (profile) await logActivity(profile, 'Moved private details to a safer place', `${old.length} residents`);
      } catch (err) {
        setSeedNote(`Some private details could not be moved yet: ${err instanceof Error ? err.message : 'unknown error'}`);
      }
    })();
  }, [isAdmin, residents, profile]);

  if (!profile) return null;

  async function loadSamples() {
    if (!profile) return;
    setSeeding(true);
    await seedResidents(profile);
    await logActivity(profile, 'Loaded sample residents', '6 fictional residents');
    setSeeding(false);
  }

  // Emulator only: vital signs, medicines, bills, belongings, stock and events for the sample residents.
  async function loadDemo() {
    if (!profile) return;
    setSeeding(true);
    setSeedNote('');
    try {
      const n = await seedDemoRecords(profile, residents);
      await logActivity(profile, 'Filled demo records', `${n} sample residents`);
      setSeedNote(`Demo records are ready for ${n} sample residents. The residents you added yourself were not changed.`);
    } catch (err) {
      setSeedNote(err instanceof Error ? err.message : 'Could not load the demo records.');
    }
    setSeeding(false);
  }

  return (
    <>
      <PageHeader
        title="Residents"
        subtitle="One record per resident, organized by Admin, Medical and Program."
        actions={
          canCreateResident(profile.role) && (
            <>
              {profile.role === 'admin' && residents.length === 0 && (
                <button className="btn" onClick={loadSamples} disabled={seeding}>
                  {seeding ? 'Loading…' : 'Load sample data'}
                </button>
              )}
              {profile.role === 'admin' && usingEmulator && residents.some((r) => r.fullName.endsWith('(sample)')) && (
                <button className="btn" onClick={loadDemo} disabled={seeding}>
                  {seeding ? 'Loading…' : 'Fill demo records'}
                </button>
              )}
              <Link to="/residents/new" className="btn primary">
                <UserPlus size={16} aria-hidden /> New admission
              </Link>
            </>
          )
        }
      />

      {seedNote && (
        <div className="notice info" role="status">
          <span>{seedNote}</span>
        </div>
      )}

      <div className="toolbar">
        <div className="search-wrap">
          <Search size={16} aria-hidden />
          <input
            className="search"
            placeholder="Search name, dorm or concern…"
            aria-label="Search residents"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select value={track} onChange={(e) => setTrack(e.target.value as 'all' | Track)}>
          <option value="all">All tracks</option>
          {(Object.keys(TRACK_LABELS) as Track[]).map((t) => (
            <option key={t} value={t}>
              {TRACK_LABELS[t]}
            </option>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'discharged' | 'all')}>
          <option value="active">Active</option>
          <option value="discharged">Discharged</option>
          <option value="all">All</option>
        </select>
        {profile.role === 'caseholder' && (
          <label className="check">
            <input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> My residents
          </label>
        )}
      </div>

      {error && <div className="error">{error}</div>}
      {loading ? (
        <Spinner />
      ) : filtered.length === 0 ? (
        <section className="card">
          {residents.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No residents yet"
              text="Admit the first resident to start their record and program timeline."
              actions={
                canCreateResident(profile.role) ? (
                  <>
                    <Link to="/residents/new" className="btn primary small">
                      <UserPlus size={14} aria-hidden /> New admission
                    </Link>
                    {profile.role === 'admin' && (
                      <button className="btn small" onClick={loadSamples} disabled={seeding}>
                        {seeding ? 'Loading…' : 'Load sample data'}
                      </button>
                    )}
                  </>
                ) : undefined
              }
            />
          ) : (
            <EmptyState icon={Search} title="No residents match" text="Try a different search or filter." />
          )}
        </section>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Track</th>
                <th>Concern</th>
                <th>Dorm and bed</th>
                <th>Day</th>
                <th>Admitted</th>
                <th>Caseholder</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`/residents/${r.id}`} className="strong">
                      {r.redFlag && (
                        <Flag size={14} className="flag-icon" aria-label={`Red flag: ${r.redFlagNote || 'needs attention'}`} />
                      )}
                      {r.fullName}
                    </Link>
                  </td>
                  <td>{residentTracks(r).map((t) => TRACK_LABELS[t].split(' (')[0]).join(' + ')}</td>
                  <td>{r.addiction || '-'}</td>
                  <td>{placeText(r) || '-'}</td>
                  <td>{r.status === 'active' ? daysBetween(r.admissionDate, today()) + 1 : '-'}</td>
                  <td>{formatDate(r.admissionDate)}</td>
                  <td>{caseholderName(r.caseholderId)}</td>
                  <td>
                    <span className={`pill ${r.status === 'active' ? 'green' : 'grey'}`}>{r.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </>
  );
}
