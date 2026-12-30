import { useRef, useState, type FormEvent } from 'react';
import { Paperclip, Upload, X } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { Field, Modal } from '../ui';
import UploadOff from '../UploadOff';
import { logActivity } from '../../lib/activity';
import { today } from '../../lib/dates';
import { AREA_INFO } from '../../lib/recordTypes';
import { recordsCollection } from '../../lib/records';
import { deleteUploaded, formatSize, storageEnabled, uploadFile } from '../../lib/storage';
import type { RecordArea, RecordEntry, RecordType, Resident, UploadedFile } from '../../types';

interface Props {
  resident: Resident;
  area: RecordArea;
  programNo: number;
  types: RecordType[];
  existing?: RecordEntry;
  /** Type to preselect when a folder is open. */
  presetTypeId?: string;
  onClose: () => void;
}

/** Add or edit one record: type, date, note and files. */
export default function RecordForm({ resident, area, programNo, types, existing, presetTypeId, onClose }: Props) {
  const { profile } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const choices = types.filter((x) => !x.hidden || x.id === existing?.typeId);
  const [typeId, setTypeId] = useState(existing?.typeId ?? presetTypeId ?? choices[0]?.id ?? '');
  const [date, setDate] = useState(existing?.date ?? today());
  const [note, setNote] = useState(existing?.note ?? '');
  const [files, setFiles] = useState<UploadedFile[]>(existing?.files ?? []);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [uploadOff, setUploadOff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const type = types.find((x) => x.id === typeId);
    if (!type) return setError('Choose the type of record.');
    if (!date) return setError('Enter the date of the record.');
    setBusy(true);
    setError('');
    try {
      const ref = existing ? doc(db, 'residents', resident.id, AREA_INFO[area].collection, existing.id) : doc(recordsCollection(resident.id, area));
      const uploaded: UploadedFile[] = [];
      for (const f of newFiles) {
        uploaded.push(await uploadFile(`residents/${resident.id}/${AREA_INFO[area].collection}/${programNo}/${ref.id}`, f, profile.name));
      }
      const now = new Date().toISOString();
      const entry: RecordEntry = {
        id: ref.id,
        programNo,
        typeId: type.id,
        typeName: type.name,
        date,
        note: note.trim(),
        files: [...files, ...uploaded],
        createdAt: existing?.createdAt ?? now,
        createdBy: existing?.createdBy ?? profile.name,
        ...(existing ? { updatedAt: now, updatedBy: profile.name } : {}),
      };
      await setDoc(ref, entry);
      for (const path of removed) await deleteUploaded(path);
      await logActivity(profile, existing ? `Edited ${area} record` : `Added ${area} record`, `${resident.fullName}: ${type.name} (${date})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the record.');
      setBusy(false);
    }
  }

  return (
    <Modal title={existing ? 'Edit record' : `Add ${area} record`} onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <div className="form-grid">
          <Field label="Type of record *">
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)} required>
              {choices.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                  {x.hidden ? ' (hidden)' : ''}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date *">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <div className="full">
            <Field label="Note (optional)">
              <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Result, finding or remark" />
            </Field>
          </div>
        </div>

        <div>
          <strong>Files</strong>
          <ul className="file-list">
            {files.map((f) => (
              <li key={f.path}>
                <Paperclip size={14} aria-hidden />
                <span className="file-name">{f.name}</span>
                <span className="muted small-text">{formatSize(f.size)}</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => {
                    setFiles(files.filter((x) => x.path !== f.path));
                    setRemoved([...removed, f.path]);
                  }}
                >
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
            {newFiles.map((f, i) => (
              <li key={`${f.name}-${i}`}>
                <Paperclip size={14} aria-hidden />
                <span className="file-name">{f.name}</span>
                <span className="muted small-text">{formatSize(f.size)} · will upload on save</span>
                <button type="button" className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setNewFiles(newFiles.filter((_, j) => j !== i))}>
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn small" onClick={() => (storageEnabled ? fileRef.current?.click() : setUploadOff(true))}>
            <Upload size={14} aria-hidden /> Add file or photo
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            accept="image/*,application/pdf,.doc,.docx"
            onChange={(e) => {
              setNewFiles([...newFiles, ...Array.from(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </div>

        {uploadOff && <UploadOff>You can still save this record without a file.</UploadOff>}
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save record'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
