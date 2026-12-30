import { useRef, useState } from 'react';
import { Check, ExternalLink, FileUp, Info, Paperclip, Trash2 } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { logActivity } from '../../lib/activity';
import { receivedCount } from '../../lib/admission';
import { ensureProgram, saveProgram } from '../../lib/programs';
import {
  ITEM_HINTS,
  ITEM_LABELS,
  REQUIREMENT_SETS,
  countItems,
  getSet,
  itemId,
  type ItemKind,
} from '../../lib/requirements';
import { STORAGE_NOTICE, deleteUploaded, formatSize, openUploaded, storageEnabled, uploadFile } from '../../lib/storage';
import { formatDate } from '../../lib/dates';
import type { ProgramRecord, RequirementEntry, Resident } from '../../types';

interface Props {
  resident: Resident;
  program: ProgramRecord | undefined;
  programNo: number;
  canEdit: boolean;
}

export default function RequirementsChecklist({ resident, program, programNo, canEdit }: Props) {
  const { profile } = useAuth();
  const [error, setError] = useState('');
  const [busyItem, setBusyItem] = useState('');
  const [changing, setChanging] = useState(false);

  if (!profile) return null;
  const set = program ? getSet(program.requirementSet) : undefined;
  const { received, required } = receivedCount(resident, program);

  async function chooseSet(key: string) {
    setError('');
    try {
      await ensureProgram(resident.id, programNo, resident.admissionDate);
      await saveProgram(resident.id, programNo, { requirementSet: key });
      await logActivity(profile!, 'Chose admission requirement set', `${resident.fullName}: Set ${key}`);
      setChanging(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  async function writeEntry(id: string, entry: RequirementEntry, action: string, label: string) {
    setError('');
    try {
      await ensureProgram(resident.id, programNo, resident.admissionDate);
      await saveProgram(resident.id, programNo, { requirements: { [id]: entry } });
      await logActivity(profile!, action, `${resident.fullName}: ${label}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  const entryOf = (id: string): RequirementEntry => program?.requirements?.[id] ?? { received: false, files: [] };

  async function toggleReceived(id: string, label: string) {
    const cur = entryOf(id);
    const next: RequirementEntry = cur.received
      ? { files: cur.files ?? [], received: false }
      : { files: cur.files ?? [], received: true, receivedAt: new Date().toISOString(), receivedBy: profile!.name };
    await writeEntry(id, next, cur.received ? 'Unmarked requirement' : 'Received requirement', label);
  }

  async function upload(id: string, label: string, files: FileList | null) {
    if (!files?.length) return;
    setBusyItem(id);
    setError('');
    try {
      const cur = entryOf(id);
      const added = [];
      for (const f of Array.from(files)) {
        added.push(await uploadFile(`residents/${resident.id}/requirements/${programNo}/${id}`, f, profile!.name));
      }
      const next: RequirementEntry = {
        received: true,
        receivedAt: cur.receivedAt ?? new Date().toISOString(),
        receivedBy: cur.receivedBy ?? profile!.name,
        files: [...(cur.files ?? []), ...added],
      };
      await writeEntry(id, next, 'Uploaded requirement file', label);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload.');
    } finally {
      setBusyItem('');
    }
  }

  async function removeFile(id: string, label: string, path: string, name: string) {
    if (!window.confirm(`Delete "${name}"? This cannot be undone.`)) return;
    const cur = entryOf(id);
    await deleteUploaded(path);
    await writeEntry(id, { ...cur, files: (cur.files ?? []).filter((f) => f.path !== path) }, 'Deleted requirement file', `${label} (${name})`);
  }

  if (!set || changing) {
    return (
      <div className="card">
        <div className="card-head">
          <h2 className="card-title">Admission requirements</h2>
          {changing && (
            <button className="btn small" onClick={() => setChanging(false)}>
              Cancel
            </button>
          )}
        </div>
        {error && <div className="error">{error}</div>}
        {canEdit ? (
          <p className="muted">
            Choose the set that matches who is admitting the patient. The checklist of documents appears next.
          </p>
        ) : (
          <p className="muted">No requirement set has been chosen yet.</p>
        )}
        {canEdit && (
          <div className="set-grid">
            {REQUIREMENT_SETS.map((s) => (
              <button
                key={s.key}
                type="button"
                className={`set-card${program?.requirementSet === s.key ? ' on' : ''}`}
                onClick={() => {
                  if (program?.requirementSet === s.key) return setChanging(false);
                  void chooseSet(s.key);
                }}
              >
                <span className="set-letter" aria-hidden>
                  {s.key}
                </span>
                <span className="set-body">
                  <strong>
                    <span className="sr-only">Set {s.key}: </span>
                    {s.title}
                  </strong>
                  <span className="muted small-text">
                    {s.people.map((p) => p.label.replace(/ \(.*\)/, '')).join(' · ')} · {countItems(s)} documents
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const pct = required ? Math.round((received / required) * 100) : 0;

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="card-title">
          Admission requirements <span className="set-tag">Set {set.key}</span>
        </h2>
        {canEdit && (
          <button className="btn small" onClick={() => setChanging(true)}>
            Change set
          </button>
        )}
      </div>
      <p className="muted small-text">{set.title}</p>

      <div className="progress-row">
        <strong>
          {received} of {required} received
        </strong>
        <span>{pct}%</span>
      </div>
      <div className="bar" aria-hidden>
        <div style={{ width: `${pct}%` }} />
      </div>

      {canEdit && !storageEnabled && (
        <div className="notice info" role="note">
          <Info size={16} aria-hidden />
          <span>{STORAGE_NOTICE}</span>
        </div>
      )}
      {error && <div className="error">{error}</div>}

      {set.people.map((person) => (
        <fieldset key={person.id} className="req-person">
          <legend>{person.label}</legend>
          <ul className="req-list">
            {person.items.map((kind: ItemKind) => {
              const id = itemId(person.id, kind);
              const entry = entryOf(id);
              const label = `${person.label.replace(/ \(.*\)/, '')}: ${ITEM_LABELS[kind]}`;
              const photoAuto = person.id === 'patient' && kind === 'recentPhoto' && !!resident.photo;
              const isReceived = entry.received || photoAuto;
              const hint = photoAuto && !entry.received ? 'Counted from the admission photo.' : ITEM_HINTS[kind];
              return (
                <li key={id} className={`req-item${isReceived ? ' got' : ''}`}>
                  <label className="req-check">
                    <input
                      type="checkbox"
                      checked={isReceived}
                      disabled={!canEdit || (photoAuto && !entry.received)}
                      onChange={() => toggleReceived(id, label)}
                    />
                    <span className="req-name">
                      {ITEM_LABELS[kind]}
                      {hint && <span className="muted small-text">{hint}</span>}
                      {entry.received && entry.receivedAt && (
                        <span className="muted small-text">
                          Received {formatDate(entry.receivedAt)}
                          {entry.receivedBy ? ` by ${entry.receivedBy}` : ''}
                        </span>
                      )}
                    </span>
                    {isReceived && (
                      <span className="req-ok">
                        <Check size={14} strokeWidth={3} aria-hidden /> Received
                      </span>
                    )}
                  </label>

                  {(entry.files ?? []).length > 0 && (
                    <ul className="file-list">
                      {(entry.files ?? []).map((f) => (
                        <li key={f.path}>
                          <Paperclip size={14} aria-hidden />
                          <span className="file-name">{f.name}</span>
                          <span className="muted small-text">{formatSize(f.size)}</span>
                          <button
                            type="button"
                            className="text-link"
                            onClick={() => openUploaded(f).catch((e) => setError(e.message))}
                          >
                            Open <ExternalLink size={12} aria-hidden />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => removeFile(id, label, f.path, f.name)}
                              aria-label={`Delete ${f.name}`}
                            >
                              <Trash2 size={15} aria-hidden />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {canEdit && (
                    <UploadButton
                      disabled={!storageEnabled}
                      busy={busyItem === id}
                      label={`Upload file for ${label}`}
                      onFiles={(files) => upload(id, label, files)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}

function UploadButton({
  disabled,
  busy,
  label,
  onFiles,
}: {
  disabled: boolean;
  busy: boolean;
  label: string;
  onFiles: (files: FileList | null) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="upload-row">
      <button
        type="button"
        className="btn small"
        disabled={disabled || busy}
        onClick={() => ref.current?.click()}
        title={disabled ? STORAGE_NOTICE : undefined}
        aria-label={label}
      >
        <FileUp size={14} aria-hidden /> {busy ? 'Uploading…' : 'Upload file'}
      </button>
      <input
        ref={ref}
        type="file"
        hidden
        multiple
        accept="image/*,.pdf,.doc,.docx"
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
