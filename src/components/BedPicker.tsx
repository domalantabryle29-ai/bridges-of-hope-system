import { AlertTriangle } from 'lucide-react';
import { Field } from './ui';
import { bedName, bedWarnings, dormOf, occupant, placeFields, useDorms } from '../lib/dorms';
import type { Bunk, Resident } from '../types';

export interface Place {
  room: string;
  dormId?: string;
  bedId?: string;
  bedLabel?: string;
  bunk: Bunk | '';
}

/** Choose a dorm, then a bed. Taken beds are shown with the name of the person in them. */
export default function BedPicker({
  value,
  onChange,
  residents,
  person,
  allowSwap,
}: {
  value: Place;
  onChange: (p: Place) => void;
  residents: Resident[];
  person: { id?: string; sex: string; age: number | null; onMeds: boolean };
  /** Let a taken bed be chosen, to swap the two residents. */
  allowSwap?: boolean;
}) {
  const { dorms, seniorAge } = useDorms();
  const d = dormOf({ ...value, bunk: value.bunk }, dorms);
  const b = d?.beds.find((x) => x.id === value.bedId);
  const warnings = bedWarnings(person, d, b, seniorAge);

  return (
    <>
      <Field label="Dorm">
        <select value={d?.id ?? ''} onChange={(e) => onChange(placeFields(dorms.find((x) => x.id === e.target.value), undefined))}>
          <option value="">Not assigned</option>
          {dorms
            .filter((x) => x.open || x.id === d?.id)
            .map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
                {x.sex === 'Any' ? '' : ` (${x.sex.toLowerCase()})`}
              </option>
            ))}
        </select>
      </Field>
      <Field label="Bed">
        <select value={b?.id ?? ''} disabled={!d} onChange={(e) => onChange(placeFields(d, d?.beds.find((x) => x.id === e.target.value)))}>
          <option value="">{d ? 'Choose a bed' : 'Choose a dorm first'}</option>
          {d?.beds.map((x) => {
            const who = occupant(residents, d.id, x.id);
            const taken = !!who && who.id !== person.id;
            return (
              <option key={x.id} value={x.id} disabled={taken && !allowSwap}>
                {bedName(x)}
                {taken ? ` · ${who.fullName}${allowSwap ? ' (swap)' : ''}` : ''}
              </option>
            );
          })}
        </select>
      </Field>
      {warnings.length > 0 && (
        <div className="notice warn full" role="status">
          <AlertTriangle size={16} aria-hidden />
          <span>{warnings.join(' ')} You can still save it.</span>
        </div>
      )}
    </>
  );
}
