import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { canCreateResident } from '../lib/permissions';
import { logActivity } from '../lib/activity';
import { buildMilestones } from '../lib/timeline';
import { concernsText } from '../lib/concerns';
import { emptyProgram } from '../lib/programs';
import { placeText } from '../lib/dorms';
import { addMove } from '../lib/moves';
import { today } from '../lib/dates';
import { ageInfo, validateAge } from '../lib/ageCheck';
import { PageHeader } from '../components/ui';
import { Stepper } from '../components/Stepper';
import BasicsFields, { type BasicsValue } from '../components/BasicsFields';
import type { Resident, StaffUser } from '../types';

export const ADMISSION_STEPS = [
  { key: 'basics', label: 'Basic details' },
  { key: 'contacts', label: 'Contact person' },
  { key: 'requirements', label: 'Requirements' },
  { key: 'intake', label: 'Intake interview' },
];

// Step 1 of the admission flow: save the resident. Steps 2 to 4 happen on the Admission page,
// which needs the resident's id so it can attach documents and the intake form.
export default function NewAdmission() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { data: staff } = useCollection<StaffUser>('users');
  const { data: residents } = useCollection<Resident>('residents');
  const [value, setValue] = useState<BasicsValue>({
    fullName: '',
    birthDate: '',
    sex: 'Male',
    tracks: ['substance'],
    concerns: [],
    otherConcern: '',
    admissionDate: today(),
    room: '',
    bunk: '',
    caseholderId: profile?.uid ?? '',
    photo: null,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!profile) return null;
  if (!canCreateResident(profile.role)) {
    return (
      <div className="card">
        <p>Only an administrator or caseholder can admit a resident.</p>
        <Link to="/residents" className="btn">
          Back to residents
        </Link>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!value.fullName.trim()) return setError('Please enter the resident’s full name.');
    if (!value.tracks.length) return setError('Choose at least one program track.');
    if (value.dormId && !value.bedId) return setError('Choose a bed, or leave the dorm unassigned for now.');
    const ageError = validateAge(value, { isAdmin: profile.role === 'admin', requireBirth: true });
    if (ageError) return setError(ageError);
    const info = ageInfo(value.birthDate, value.admissionDate);
    setBusy(true);
    setError('');
    try {
      const track = value.tracks[0]!;
      const resident: Omit<Resident, 'id'> = {
        fullName: value.fullName.trim(),
        birthDate: value.birthDate,
        sex: value.sex,
        track,
        tracks: value.tracks,
        concerns: value.concerns,
        addiction: concernsText(value.concerns, value.otherConcern),
        photo: value.photo,
        admissionDate: value.admissionDate,
        status: 'active',
        room: value.room.trim(),
        bunk: value.bunk,
        dormId: value.dormId ?? '',
        bedId: value.bedId ?? '',
        bedLabel: value.bedLabel ?? '',
        caseholderId: value.caseholderId,
        contactPersons: [],
        programNo: 1,
        ...(info.needsConsent && value.consent
          ? { guardianConsent: { name: value.consent.name.trim(), at: new Date().toISOString(), by: profile.name } }
          : {}),
        ...(info.outOfRange ? { ageException: { approvedBy: profile.name, at: new Date().toISOString() } } : {}),
        redFlag: false,
        redFlagNote: '',
        program: { behavior: '', incidents: '', dayPass: 'none' },
        milestones: buildMilestones(track, value.admissionDate),
        createdAt: new Date().toISOString(),
      };
      const ref = doc(collection(db, 'residents'));
      const batch = writeBatch(db);
      batch.set(ref, resident);
      batch.set(doc(db, 'residents', ref.id, 'programs', '1'), emptyProgram(1, value.admissionDate));
      if (value.bedId) {
        addMove(batch, {
          residentId: ref.id,
          residentName: resident.fullName,
          from: 'New admission',
          to: placeText(value),
          date: value.admissionDate,
          reason: 'Admission',
          by: profile.name,
        });
      }
      await batch.commit();
      await logActivity(profile, 'Admitted resident', resident.fullName);
      navigate(`/residents/${ref.id}/admission?step=contacts`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <>
      <p>
        <Link to="/residents" className="back-link">
          <ArrowLeft size={16} aria-hidden /> All residents
        </Link>
      </p>
      <PageHeader title="New admission" subtitle="Step 1 of 4. You can finish the other steps later from the resident's profile." />
      <Stepper steps={ADMISSION_STEPS.map((s) => ({ ...s, done: false }))} current="basics" />
      <form onSubmit={submit} className="card form-stack">
        <BasicsFields value={value} onChange={setValue} staff={staff} residents={residents} />
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <Link to="/residents" className="btn">
            Cancel
          </Link>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save and continue'}
          </button>
        </div>
      </form>
    </>
  );
}
