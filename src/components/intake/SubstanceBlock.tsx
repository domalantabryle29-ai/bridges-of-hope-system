import { TextInput } from '../form';
import type { SubstanceHistory } from '../../types';

interface Props {
  title: string;
  value: SubstanceHistory | undefined;
  onChange: (next: SubstanceHistory) => void;
  fields?: { key: string; label: string }[];
}

const DEFAULT_FIELDS = [
  { key: 'started', label: 'Started' },
  { key: 'frequency', label: 'Frequency' },
  { key: 'lastIntake', label: 'Last intake' },
];

/** One "Started / Frequency / Last intake" group from the drug history page. */
export default function SubstanceBlock({ title, value = {}, onChange, fields = DEFAULT_FIELDS }: Props) {
  return (
    <fieldset className="substance">
      <legend>{title}</legend>
      <div className="form-grid">
        {fields.map((f) => (
          <TextInput key={f.key} label={f.label} value={value[f.key]} onChange={(v) => onChange({ ...value, [f.key]: v })} />
        ))}
      </div>
    </fieldset>
  );
}
