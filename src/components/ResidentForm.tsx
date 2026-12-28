import { useState, type FormEvent } from 'react';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { Field, Modal } from './ui';
import { logActivity } from '../lib/activity';
import { buildMilestones } from '../lib/timeline';
import { today } from '../lib/dates';
import { TRACK_LABELS, type Resident, type StaffUser, type Track } from '../types';

interface Props {
  existing?: Resident;
  staff: StaffUser[];
  onClose: () => void;
  onSaved?: (id: string) => void;
}

export default function ResidentForm({ existing, staff, onClose, onSaved }: Props) {
  const { profile } = useAuth();
  const [form, setForm] = useState({
    fullName: existing?.fullName ?? '',
    birthDate: existing?.birthDate ?? '',
    sex: existing?.sex ?? 'Male',
    track: (existing?.track ?? 'substance') as Track,
    addiction: existing?.addiction ?? '',
    admissionDate: existing?.admissionDate ?? today(),
    room: existing?.room ?? '',
    caseholderId: existing?.caseholderId ?? profile?.uid ?? '',
    status: existing?.status ?? 'active',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  const caseholders = staff.filter((s) => s.active && (s.role === 'caseholder' || s.role === 'admin'));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBusy(true);
    setError('');
    try {
      if (existing) {
        await updateDoc(doc(db, 'residents', existing.id), form);
        await logActivity(profile, 'Edited resident', form.fullName);
        onSaved?.(existing.id);
      } else {
        const resident: Omit<Resident, 'id'> = {
          ...form,
          redFlag: false,
          redFlagNote: '',
          admin: { guardian: '', contact: '', legal: '' },
          medical: { illnesses: '', medicines: '', labs: '' },
          program: { behavior: '', incidents: '', dayPass: 'none' },
          milestones: buildMilestones(form.track, form.admissionDate),
          createdAt: new Date().toISOString(),
        };
        const ref = await addDoc(collection(db, 'residents'), resident);
        await logActivity(profile, 'Admitted resident', form.fullName);
        onSaved?.(ref.id);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={existing ? 'Edit resident' : 'New admission'} onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <Field label="Full name *">
          <input value={form.fullName} onChange={(e) => set('fullName', e.target.value)} required />
        </Field>
        <Field label="Birth date">
          <input type="date" value={form.birthDate} onChange={(e) => set('birthDate', e.target.value)} />
        </Field>
        <Field label="Sex">
          <select value={form.sex} onChange={(e) => set('sex', e.target.value)}>
            <option>Male</option>
            <option>Female</option>
            <option>Other</option>
          </select>
        </Field>
        <Field label="Program track *">
          <select
            value={form.track}
            onChange={(e) => set('track', e.target.value as Track)}
            disabled={!!existing}
            title={existing ? 'The track cannot be changed after admission' : ''}
          >
            {(Object.keys(TRACK_LABELS) as Track[]).map((t) => (
              <option key={t} value={t}>
                {TRACK_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Addiction / concern">
          <input
            value={form.addiction}
            onChange={(e) => set('addiction', e.target.value)}
            placeholder="e.g. Alcohol, online gaming"
          />
        </Field>
        <Field label="Admission date *">
          <input
            type="date"
            value={form.admissionDate}
            onChange={(e) => set('admissionDate', e.target.value)}
            disabled={!!existing}
            required
          />
        </Field>
        <Field label="Room">
          <input value={form.room} onChange={(e) => set('room', e.target.value)} />
        </Field>
        <Field label="Caseholder">
          <select value={form.caseholderId} onChange={(e) => set('caseholderId', e.target.value)}>
            <option value="">Unassigned</option>
            {caseholders.map((s) => (
              <option key={s.uid} value={s.uid}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        {existing && (
          <Field label="Status">
            <select value={form.status} onChange={(e) => set('status', e.target.value as 'active' | 'discharged')}>
              <option value="active">Active</option>
              <option value="discharged">Discharged</option>
            </select>
          </Field>
        )}
        {error && <div className="error full">{error}</div>}
        <div className="form-actions full">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Admit resident'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
