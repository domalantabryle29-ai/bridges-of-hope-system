import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DoorOpen } from 'lucide-react';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { logActivity } from '../lib/activity';
import { compressImage } from '../lib/image';
import { formatDate, formatTime, localDate, today } from '../lib/dates';
import { EmptyState, Field, Modal, PageHeader, Spinner } from '../components/ui';
import type { Resident, Visitor } from '../types';

export default function Visitors() {
  const { profile } = useAuth();
  const { data: visitors, loading, error } = useCollection<Visitor>('visitors', 'timeIn', 'desc', 300);
  const { data: residents } = useCollection<Resident>('residents', 'fullName');
  const [params, setParams] = useSearchParams();
  const [showForm, setShowForm] = useState(params.get('new') === '1');
  const [onlyToday, setOnlyToday] = useState(true);

  // Opened from a dashboard shortcut (?new=1): clear the flag so a refresh does not reopen it
  useEffect(() => {
    if (params.get('new')) setParams({}, { replace: true });
  }, [params, setParams]);

  if (!profile) return null;
  const now = today();
  const shown = onlyToday ? visitors.filter((v) => localDate(v.timeIn) === now) : visitors;

  async function checkOut(v: Visitor) {
    if (!profile) return;
    await updateDoc(doc(db, 'visitors', v.id), { timeOut: new Date().toISOString() });
    await logActivity(profile, 'Visitor checked out', `${v.visitorName} (visiting ${v.residentName})`);
  }

  return (
    <>
      <PageHeader
        title="Visitor log"
        subtitle="Replaces the paper logbook."
        actions={
          <button className="btn primary" onClick={() => setShowForm(true)}>
            <DoorOpen size={16} aria-hidden /> Check in visitor
          </button>
        }
      />
      <div className="toolbar">
        <label className="check">
          <input type="checkbox" checked={onlyToday} onChange={(e) => setOnlyToday(e.target.checked)} /> Today only
        </label>
      </div>

      {error && <div className="error">{error}</div>}
      {loading ? (
        <Spinner />
      ) : shown.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={DoorOpen}
            title={onlyToday ? 'No visitors logged today' : 'No visitors logged yet'}
            text="Record each visitor when they arrive and check them out when they leave."
            actions={
              <button className="btn primary small" onClick={() => setShowForm(true)}>
                <DoorOpen size={14} aria-hidden /> Check in a visitor
              </button>
            }
          />
        </section>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead>
              <tr>
                <th>Photo</th>
                <th>Visitor</th>
                <th>Relationship</th>
                <th>Visiting</th>
                <th>Date</th>
                <th>In</th>
                <th>Out</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((v) => (
                <tr key={v.id}>
                  <td>{v.photo ? <img className="thumb" src={v.photo} alt={v.visitorName} /> : <span className="thumb empty-thumb">-</span>}</td>
                  <td className="strong">{v.visitorName}</td>
                  <td>{v.relationship || '-'}</td>
                  <td>{v.residentName}</td>
                  <td>{formatDate(v.timeIn)}</td>
                  <td>{formatTime(v.timeIn)}</td>
                  <td>{v.timeOut ? formatTime(v.timeOut) : <span className="tag warning">Inside</span>}</td>
                  <td>
                    {!v.timeOut && (
                      <button className="btn small" onClick={() => checkOut(v)}>
                        Check out
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && <CheckInForm residents={residents.filter((r) => r.status === 'active')} onClose={() => setShowForm(false)} />}
    </>
  );
}

function CheckInForm({ residents, onClose }: { residents: Resident[]; onClose: () => void }) {
  const { profile } = useAuth();
  const [visitorName, setVisitorName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [residentId, setResidentId] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await compressImage(file));
    } catch {
      setError('Could not read that photo.');
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const resident = residents.find((r) => r.id === residentId);
    if (!resident) {
      setError('Please choose the resident being visited.');
      return;
    }
    setBusy(true);
    try {
      await addDoc(collection(db, 'visitors'), {
        visitorName: visitorName.trim(),
        relationship: relationship.trim(),
        residentId,
        residentName: resident.fullName,
        timeIn: new Date().toISOString(),
        timeOut: null,
        photo,
        recordedBy: profile.name,
      });
      await logActivity(profile, 'Visitor checked in', `${visitorName.trim()} (visiting ${resident.fullName})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title="Check in visitor" onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <Field label="Visitor name *">
          <input value={visitorName} onChange={(e) => setVisitorName(e.target.value)} required />
        </Field>
        <Field label="Relationship to resident">
          <input value={relationship} onChange={(e) => setRelationship(e.target.value)} placeholder="e.g. Mother, Friend" />
        </Field>
        <Field label="Resident being visited *">
          <select value={residentId} onChange={(e) => setResidentId(e.target.value)} required>
            <option value="">Choose…</option>
            {residents.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fullName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Photo (optional)">
          <input type="file" accept="image/*" capture="user" onChange={onPhoto} />
        </Field>
        {photo && <img className="preview" src={photo} alt="Visitor preview" />}
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Check in'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
