import { useState, type FormEvent } from 'react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { Field, Modal } from './ui';
import BasicsFields, { type BasicsValue } from './BasicsFields';
import { logActivity } from '../lib/activity';
import { concernsText } from '../lib/concerns';
import { ageInfo, validateAge } from '../lib/ageCheck';
import { today } from '../lib/dates';
import { placeFields, placeText } from '../lib/dorms';
import { addMove } from '../lib/moves';
import { residentTracks, type Resident, type StaffUser } from '../types';

// Edit window for a resident's basic details. New admissions use the NewAdmission page.
interface Props {
  existing: Resident;
  staff: StaffUser[];
  onClose: () => void;
}

export default function ResidentForm({ existing, staff, onClose }: Props) {
  const { profile } = useAuth();
  const knownConcerns = existing.concerns ?? [];
  const [value, setValue] = useState<BasicsValue>({
    fullName: existing.fullName,
    birthDate: existing.birthDate,
    sex: existing.sex,
    tracks: residentTracks(existing),
    concerns: knownConcerns,
    // Older records only have free text; show it as "other" so nothing is lost.
    otherConcern: knownConcerns.length ? '' : existing.addiction,
    admissionDate: existing.admissionDate,
    room: existing.room,
    bunk: existing.bunk ?? '',
    dormId: existing.dormId,
    bedId: existing.bedId,
    bedLabel: existing.bedLabel,
    caseholderId: existing.caseholderId,
    photo: existing.photo ?? null,
    consent: existing.guardianConsent ? { name: existing.guardianConsent.name, confirmed: true } : undefined,
    exception: !!existing.ageException,
  });
  const [status, setStatus] = useState(existing.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!value.tracks.length) {
      setError('Choose at least one program track.');
      return;
    }
    // Re-check the age only when the birth date was changed, so older records are never blocked.
    const dateChanged = value.birthDate !== existing.birthDate;
    if (dateChanged) {
      const ageError = validateAge(value, { isAdmin: profile.role === 'admin', requireBirth: false });
      if (ageError) {
        setError(ageError);
        return;
      }
    }
    const info = ageInfo(value.birthDate, existing.admissionDate);
    setBusy(true);
    setError('');
    try {
      const leaving = status === 'discharged' && existing.status === 'active';
      const batch = writeBatch(db);
      batch.update(doc(db, 'residents', existing.id), {
        ...(dateChanged
          ? {
              guardianConsent:
                info.needsConsent && value.consent
                  ? existing.guardianConsent?.name === value.consent.name.trim()
                    ? existing.guardianConsent
                    : { name: value.consent.name.trim(), at: new Date().toISOString(), by: profile.name }
                  : null,
              ageException: info.outOfRange ? existing.ageException ?? { approvedBy: profile.name, at: new Date().toISOString() } : null,
            }
          : {}),
        fullName: value.fullName.trim(),
        birthDate: value.birthDate,
        sex: value.sex,
        track: value.tracks[0],
        tracks: value.tracks,
        concerns: value.concerns,
        addiction: concernsText(value.concerns, value.otherConcern),
        caseholderId: value.caseholderId,
        photo: value.photo,
        status,
        // A discharged resident leaves the bed free for someone else.
        ...(leaving ? placeFields(undefined, undefined) : {}),
      });
      if (leaving && placeText(existing)) {
        addMove(batch, {
          residentId: existing.id,
          residentName: value.fullName.trim(),
          from: placeText(existing),
          to: 'Discharged',
          date: today(),
          reason: 'Discharged',
          by: profile.name,
        });
      }
      await batch.commit();
      await logActivity(profile, 'Edited resident', value.fullName);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Edit resident" onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <BasicsFields value={value} onChange={setValue} staff={staff} lockAdmissionDate />
        <p className="muted small-text">Changing the tracks does not change the timeline that was already made.</p>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'discharged')}>
            <option value="active">Active</option>
            <option value="discharged">Discharged</option>
          </select>
        </Field>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
