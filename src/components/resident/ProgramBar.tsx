import { useState, type FormEvent } from 'react';
import { RotateCcw } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { logActivity } from '../../lib/activity';
import { concernsText } from '../../lib/concerns';
import { currentProgramNo, ordinal, startNextProgram } from '../../lib/programs';
import { today } from '../../lib/dates';
import { Field, Modal } from '../ui';
import { useCollection } from '../../lib/useCollection';
import BasicsFields, { type BasicsValue } from '../BasicsFields';
import { residentTracks, type ProgramRecord, type Resident, type StaffUser } from '../../types';

interface Props {
  resident: Resident;
  programs: ProgramRecord[];
  viewNo: number;
  onView: (no: number) => void;
  staff: StaffUser[];
  canEdit: boolean;
}

/** Switch between the 1st program, 2nd program and so on, and start a new one after a relapse. */
export default function ProgramBar({ resident, programs, viewNo, onView, staff, canEdit }: Props) {
  const current = currentProgramNo(resident);
  const numbers = Array.from(new Set([...programs.map((p) => p.no), current])).sort((a, b) => a - b);
  const [starting, setStarting] = useState(false);

  return (
    <div className="program-bar">
      <label className="program-select">
        <span className="sr-only">Program</span>
        <select value={viewNo} onChange={(e) => onView(Number(e.target.value))} aria-label="Program">
          {numbers.map((n) => (
            <option key={n} value={n}>
              {ordinal(n)} program{n === current ? ' (current)' : ''}
            </option>
          ))}
        </select>
      </label>
      {canEdit && (
        <button className="btn small" onClick={() => setStarting(true)}>
          <RotateCcw size={14} aria-hidden /> Start {ordinal(current + 1)} program
        </button>
      )}
      {starting && <StartNextModal resident={resident} staff={staff} onClose={() => setStarting(false)} onDone={onView} />}
    </div>
  );
}

function StartNextModal({
  resident,
  staff,
  onClose,
  onDone,
}: {
  resident: Resident;
  staff: StaffUser[];
  onClose: () => void;
  onDone: (no: number) => void;
}) {
  const { profile } = useAuth();
  const { data: residents } = useCollection<Resident>('residents');
  const current = currentProgramNo(resident);
  const [outcome, setOutcome] = useState('Relapse');
  const [value, setValue] = useState<BasicsValue>({
    fullName: resident.fullName,
    birthDate: resident.birthDate,
    sex: resident.sex,
    tracks: residentTracks(resident),
    concerns: resident.concerns ?? [],
    otherConcern: resident.concerns?.length ? '' : resident.addiction,
    admissionDate: today(),
    room: '',
    bunk: '',
    caseholderId: resident.caseholderId,
    photo: resident.photo ?? null,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!value.tracks.length) return setError('Choose at least one program track.');
    if (value.dormId && !value.bedId) return setError('Choose a bed, or leave the dorm unassigned for now.');
    setBusy(true);
    setError('');
    try {
      const no = await startNextProgram(resident, {
        startDate: value.admissionDate,
        outcome,
        tracks: value.tracks,
        concerns: value.concerns,
        addiction: concernsText(value.concerns, value.otherConcern),
        caseholderId: value.caseholderId,
        place: { room: value.room.trim(), bunk: value.bunk, dormId: value.dormId ?? '', bedId: value.bedId ?? '', bedLabel: value.bedLabel ?? '' },
        by: profile.name,
      });
      await logActivity(profile, `Started ${ordinal(no)} program`, `${resident.fullName} (${outcome})`);
      onDone(no);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start the new program.');
      setBusy(false);
    }
  }

  return (
    <Modal title={`Start ${ordinal(current + 1)} program`} onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <p className="muted small-text">
          The {ordinal(current)} program is closed and kept for viewing. The name, photo and contact persons stay. The
          Admin, Medical and Program details, the requirements and the intake form start clean.
        </p>
        <Field label={`How did the ${ordinal(current)} program end?`}>
          <input value={outcome} onChange={(e) => setOutcome(e.target.value)} list="outcome-list" />
          <datalist id="outcome-list">
            {['Relapse', 'Pulled out', 'Completed', 'Re-entry'].map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </Field>
        <BasicsFields value={value} onChange={setValue} staff={staff} residents={residents.filter((r) => r.id !== resident.id)} hideIdentity />
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Starting…' : `Start ${ordinal(current + 1)} program`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
