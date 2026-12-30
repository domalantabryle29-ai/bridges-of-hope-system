import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { canEditSection } from '../../lib/permissions';
import { logActivity } from '../../lib/activity';
import { Field } from '../ui';
import type { Resident } from '../../types';

export interface FieldDef {
  key: string;
  label: string;
  multiline?: boolean;
  options?: [string, string][];
}

const ENDED = 'This program has ended, so its details can only be viewed.';
const VIEW_ONLY = 'You can view this section but not edit it.';

/** A section kept on the resident's main record. */
export default function SectionForm({
  resident,
  section,
  fields,
  readOnly,
}: {
  resident: Resident;
  section: 'program';
  fields: FieldDef[];
  readOnly?: boolean;
}) {
  const { profile } = useAuth();
  if (!profile) return null;
  const allowed = canEditSection(profile.role, section);
  return (
    <FieldsForm
      initial={resident[section] as unknown as Record<string, string>}
      fields={fields}
      editable={!readOnly && allowed}
      note={sectionNote(!readOnly, allowed)}
      saveLabel={`Save ${section}`}
      onSave={async (values) => {
        await updateDoc(doc(db, 'residents', resident.id), { [section]: values });
        await logActivity(profile, `Updated ${section} record`, resident.fullName);
      }}
    />
  );
}

export const sectionNote = (current: boolean, allowed: boolean) => (!current ? ENDED : allowed ? undefined : VIEW_ONLY);

/** The fields and Save button shared by every text section. */
export function FieldsForm({
  initial,
  fields,
  editable,
  note,
  saveLabel,
  onSave,
}: {
  initial: Record<string, string>;
  fields: FieldDef[];
  editable: boolean;
  note?: string;
  saveLabel: string;
  onSave: (values: Record<string, string>) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, string>>({ ...initial });
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // Follow the saved text, but only when it really changed, so other updates never erase what is being typed.
  const saved0 = JSON.stringify(initial);
  useEffect(() => setValues(JSON.parse(saved0) as Record<string, string>), [saved0]);

  async function save() {
    setError('');
    try {
      await onSave(values);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  return (
    <div className="card form-stack">
      {!editable && note && <p className="muted small-text">{note}</p>}
      {fields.map((f) => (
        <Field key={f.key} label={f.label}>
          {f.options ? (
            <select
              value={values[f.key] ?? ''}
              disabled={!editable}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            >
              {f.options.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          ) : f.multiline ? (
            <textarea
              rows={4}
              value={values[f.key] ?? ''}
              disabled={!editable}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            />
          ) : (
            <input
              value={values[f.key] ?? ''}
              disabled={!editable}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            />
          )}
        </Field>
      ))}
      {error && <div className="error">{error}</div>}
      {editable && (
        <div className="form-actions">
          {saved && (
            <span className="ok" role="status">
              <Check size={16} aria-hidden /> Saved
            </span>
          )}
          <button className="btn primary" onClick={save}>
            {saveLabel}
          </button>
        </div>
      )}
    </div>
  );
}
