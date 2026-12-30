import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { NotebookPen, Printer, Trash2 } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState, Field, Spinner } from '../ui';
import { logActivity } from '../../lib/activity';
import { clock, formatDate, localNow } from '../../lib/dates';
import { useResidentCollection } from '../../lib/useResidentCollection';
import type { NurseNote, Resident } from '../../types';

/** Nurse's notes: date, time and note. A saved note cannot be changed; a correction is a new note. */
export default function NurseNotes({ resident, programNo, canEdit }: { resident: Resident; programNo: number; canEdit: boolean }) {
  const { profile } = useAuth();
  const { data, loading, error: loadError } = useResidentCollection<NurseNote>(resident.id, 'nurseNotes');
  const [at, setAt] = useState(localNow());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const notes = useMemo(
    () => data.filter((n) => n.programNo === programNo).sort((a, b) => b.at.localeCompare(a.at) || b.createdAt.localeCompare(a.createdAt)),
    [data, programNo],
  );

  async function save() {
    if (!profile) return;
    if (!note.trim()) return setError('Write the note first.');
    if (!at || at > localNow()) return setError('The date and time cannot be in the future.');
    setBusy(true);
    setError('');
    try {
      await addDoc(collection(db, 'residents', resident.id, 'nurseNotes'), {
        programNo,
        at,
        note: note.trim(),
        by: profile.name,
        uid: profile.uid,
        createdAt: new Date().toISOString(),
      });
      await logActivity(profile, "Added a nurse's note", resident.fullName);
      setNote('');
      setAt(localNow());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(n: NurseNote) {
    if (!profile || !window.confirm('Delete this note? This cannot be undone.')) return;
    try {
      await deleteDoc(doc(db, 'residents', resident.id, 'nurseNotes', n.id));
      await logActivity(profile, "Deleted a nurse's note", `${resident.fullName} (${formatDate(n.at)}, written by ${n.by})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete.');
    }
  }

  return (
    <section className="card">
      <div className="card-head wrap-head">
        <h2 className="card-title">Nurse&apos;s notes</h2>
        <Link className="btn small" to={`/print/${resident.id}/notes?program=${programNo}`} target="_blank" rel="noopener">
          <Printer size={14} aria-hidden /> Print
        </Link>
      </div>

      {canEdit && (
        <div className="note-form">
          <Field label="Date and time">
            <input type="datetime-local" value={at} max={localNow()} onChange={(e) => setAt(e.target.value)} />
          </Field>
          <Field label="Note">
            <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Observation, complaint, action taken, doctor's referral" />
          </Field>
          <div className="form-actions">
            <span className="muted small-text">Saved notes cannot be changed. To correct one, add a new note.</span>
            <button className="btn primary" onClick={() => void save()} disabled={busy}>
              {busy ? 'Saving…' : 'Save note'}
            </button>
          </div>
        </div>
      )}

      {(error || loadError) && <div className="error">{error || loadError}</div>}
      {loading ? (
        <Spinner />
      ) : notes.length === 0 ? (
        <EmptyState icon={NotebookPen} title="No notes yet" text="Daily notes appear here, newest first." />
      ) : (
        <ul className="note-list">
          {notes.map((n) => (
            <li key={n.id}>
              <div className="note-when">
                <strong>{formatDate(n.at)}</strong>
                <span className="muted small-text">{clock(n.at.slice(11, 16))}</span>
              </div>
              <div className="note-body">
                <p>{n.note}</p>
                <span className="muted small-text">{n.by}</span>
              </div>
              {profile?.role === 'admin' && (
                <button className="icon-btn" aria-label={`Delete note from ${formatDate(n.at)}`} onClick={() => void remove(n)}>
                  <Trash2 size={15} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
