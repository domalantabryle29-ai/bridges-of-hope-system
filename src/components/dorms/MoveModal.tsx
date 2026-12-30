import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import BedPicker, { type Place } from '../BedPicker';
import { Field, Modal } from '../ui';
import { logActivity } from '../../lib/activity';
import { ageOn } from '../../lib/ageCheck';
import { today } from '../../lib/dates';
import { occupant, placeFields, placeText } from '../../lib/dorms';
import { addMove, takesMedicine } from '../../lib/moves';
import type { Resident } from '../../types';

const REASONS = ['Monthly shuffle', 'Medical reason', 'Behavior', "Resident's request", 'First bed assignment', 'Other'];

/** Move one resident to another bed. Choosing a taken bed swaps the two residents. */
export default function MoveModal({
  resident: preset,
  start,
  residents,
  onClose,
}: {
  resident?: Resident;
  /** Bed to preselect, when opened from an empty bed. */
  start?: Place;
  residents: Resident[];
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const active = residents.filter((r) => r.status === 'active').sort((a, b) => a.fullName.localeCompare(b.fullName));
  const [id, setId] = useState(preset?.id ?? '');
  const r = active.find((x) => x.id === id);
  const keep = (x?: Resident): Place => ({ room: x?.room ?? '', dormId: x?.dormId, bedId: x?.bedId, bedLabel: x?.bedLabel, bunk: x?.bunk ?? '' });
  const [place, setPlace] = useState<Place>(start ?? keep(preset));
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState(preset && !preset.bedId ? 'First bed assignment' : REASONS[0]!);
  const [onMeds, setOnMeds] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setOnMeds(false);
    if (r) takesMedicine(r).then((v) => live && setOnMeds(v), () => undefined);
    return () => {
      live = false;
    };
    // only when another resident is chosen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const other = place.dormId && place.bedId ? occupant(residents, place.dormId, place.bedId) : undefined;
  const swap = other && other.id !== id ? other : undefined;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!r) return setError('Choose a resident.');
    if (place.dormId && !place.bedId) return setError('Choose a bed in this dorm.');
    if ((r.dormId ?? '') === (place.dormId ?? '') && (r.bedId ?? '') === (place.bedId ?? '') && r.room === place.room) {
      return setError('The resident is already in this bed.');
    }
    setBusy(true);
    setError('');
    try {
      const to = placeText(place) || 'No bed';
      const from = placeText(r) || 'No bed';
      const batch = writeBatch(db);
      batch.update(doc(db, 'residents', r.id), { ...placeFields(undefined, undefined), ...place });
      addMove(batch, { residentId: r.id, residentName: r.fullName, from, to, date, reason, by: profile.name });
      if (swap) {
        batch.update(doc(db, 'residents', swap.id), { room: r.room ?? '', dormId: r.dormId ?? '', bedId: r.bedId ?? '', bedLabel: r.bedLabel ?? '', bunk: r.bunk ?? '' });
        addMove(batch, { residentId: swap.id, residentName: swap.fullName, from: to, to: from, date, reason: `Swap with ${r.fullName}`, by: profile.name });
      }
      await batch.commit();
      await logActivity(profile, swap ? 'Swapped beds' : 'Moved resident to a bed', `${r.fullName}${swap ? ` and ${swap.fullName}` : ''}: ${to}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move the resident.');
      setBusy(false);
    }
  }

  return (
    <Modal title="Move to a bed" onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <Field label="Resident">
          <select
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              if (!start) setPlace(keep(active.find((x) => x.id === e.target.value)));
            }}
          >
            <option value="">Choose a resident</option>
            {active.map((x) => (
              <option key={x.id} value={x.id}>
                {x.fullName} · {placeText(x) || 'no bed'}
              </option>
            ))}
          </select>
        </Field>
        <div className="form-grid">
          <BedPicker value={place} onChange={setPlace} residents={residents} person={{ id, sex: r?.sex ?? '', age: ageOn(r?.birthDate), onMeds }} allowSwap />
          <Field label="Date">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Reason">
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </Field>
        </div>
        {swap && r && (
          <div className="notice info" role="status">
            <ArrowRightLeft size={16} aria-hidden />
            <span>
              {swap.fullName} is in this bed and will move to {placeText(r) || 'no bed'}.
            </span>
          </div>
        )}
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : swap ? 'Swap beds' : 'Move resident'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
