import { useAuth } from '../../auth/AuthContext';
import { logActivity } from '../../lib/activity';
import { savePrivateDetails, usePrivateDetails, type PrivateKind } from '../../lib/privateDetails';
import type { Resident } from '../../types';
import { Spinner } from '../ui';
import { FieldsForm, type FieldDef } from './SectionForm';

/** Legal or medical text of one program, kept in a document that house staff cannot read. */
export default function PrivateForm({
  resident,
  kind,
  programNo,
  fields,
  editable,
  note,
  legacy,
}: {
  resident: Resident;
  kind: PrivateKind;
  programNo: number;
  fields: FieldDef[];
  editable: boolean;
  note?: string;
  /** Text still in the old place, shown until an administrator opens the Residents page and it is moved. */
  legacy?: Record<string, string | undefined>;
}) {
  const { profile } = useAuth();
  const { values, error } = usePrivateDetails(resident.id, kind, programNo);
  if (!profile) return null;
  if (error) return <div className="error">{error}</div>;
  if (!values) return <Spinner />;
  const label = kind === 'legalDetails' ? 'legal' : 'medical';
  const shown = Object.fromEntries(fields.map((f) => [f.key, values[f.key] ?? legacy?.[f.key] ?? '']));
  return (
    <FieldsForm
      key={`${kind}-${programNo}`}
      initial={shown}
      fields={fields}
      editable={editable}
      note={note}
      saveLabel={`Save ${label}`}
      onSave={async (v) => {
        await savePrivateDetails(resident.id, kind, programNo, v);
        await logActivity(profile, `Updated ${label} details`, resident.fullName);
      }}
    />
  );
}
