import { useState, type FormEvent } from 'react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { Field, Modal } from '../ui';
import { logActivity } from '../../lib/activity';
import { EVENT_TYPES } from '../../lib/calendar';
import { formatDate } from '../../lib/dates';
import type { CalendarEvent, Resident, StaffUser } from '../../types';

export default function EventForm({
  event,
  date,
  residents,
  staff,
  onClose,
}: {
  event?: CalendarEvent;
  date: string;
  residents: Resident[];
  staff: StaffUser[];
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const [v, setV] = useState({
    title: event?.title ?? '',
    type: event?.type ?? EVENT_TYPES[0]!,
    date: event?.date ?? date,
    start: event?.start ?? '',
    end: event?.end ?? '',
    place: event?.place ?? '',
    notes: event?.notes ?? '',
    residentId: event?.residentId ?? '',
    assignedTo: event?.assignedTo ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (p: Partial<typeof v>) => setV({ ...v, ...p });
  const people = residents.filter((r) => r.status === 'active' || r.id === event?.residentId).sort((a, b) => a.fullName.localeCompare(b.fullName));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!v.title.trim()) return setError('Enter what this is about.');
    if (!v.date) return setError('Choose the date.');
    if (v.end && !v.start) return setError('Enter the start time too.');
    if (v.start && v.end && v.end <= v.start) return setError('The end time must be after the start time.');
    setBusy(true);
    setError('');
    try {
      const data = {
        ...v,
        title: v.title.trim(),
        type: v.type.trim() || 'Other',
        place: v.place.trim(),
        notes: v.notes.trim(),
        residentName: residents.find((r) => r.id === v.residentId)?.fullName ?? '',
        assignedName: staff.find((s) => s.uid === v.assignedTo)?.name ?? '',
      };
      if (event) await updateDoc(doc(db, 'events', event.id), data);
      else await addDoc(collection(db, 'events'), { ...data, createdBy: profile.name, createdByUid: profile.uid, createdAt: new Date().toISOString() });
      await logActivity(profile, event ? 'Changed a calendar event' : 'Added a calendar event', `${data.title} (${formatDate(v.date)})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  async function remove() {
    if (!profile || !event || !window.confirm(`Delete "${event.title}"?`)) return;
    try {
      await deleteDoc(doc(db, 'events', event.id));
      await logActivity(profile, 'Deleted a calendar event', `${event.title} (${formatDate(event.date)})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete.');
    }
  }

  return (
    <Modal title={event ? 'Edit event' : 'Add to calendar'} onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <div className="form-grid">
          <div className="full">
            <Field label="What *">
              <input value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Monthly case conference" autoFocus />
            </Field>
          </div>
          <Field label="Type">
            <input list="event-types" value={v.type} onChange={(e) => set({ type: e.target.value })} />
          </Field>
          <datalist id="event-types">
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
          <Field label="Date *">
            <input type="date" value={v.date} onChange={(e) => set({ date: e.target.value })} required />
          </Field>
          <Field label="Starts">
            <input type="time" value={v.start} onChange={(e) => set({ start: e.target.value })} />
          </Field>
          <Field label="Ends">
            <input type="time" value={v.end} onChange={(e) => set({ end: e.target.value })} />
          </Field>
          <Field label="Resident">
            <select value={v.residentId} onChange={(e) => set({ residentId: e.target.value })}>
              <option value="">Not about one resident</option>
              {people.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.fullName}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Remind">
            <select value={v.assignedTo} onChange={(e) => set({ assignedTo: e.target.value })}>
              <option value="">Everyone</option>
              {staff
                .filter((s) => s.active)
                .map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name}
                  </option>
                ))}
            </select>
          </Field>
          <div className="full">
            <Field label="Place">
              <input value={v.place} onChange={(e) => set({ place: e.target.value })} />
            </Field>
          </div>
          <div className="full">
            <Field label="Notes">
              <textarea rows={3} value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          {event && (
            <button type="button" className="btn" onClick={() => void remove()}>
              Delete
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save event'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
