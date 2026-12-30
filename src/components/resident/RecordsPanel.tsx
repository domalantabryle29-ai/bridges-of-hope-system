import { useMemo, useState } from 'react';
import { ArrowLeft, FolderOpen, List, Paperclip, Pencil, Plus, Settings2, Trash2 } from 'lucide-react';
import { deleteDoc, doc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState, Spinner } from '../ui';
import { logActivity } from '../../lib/activity';
import { formatDate } from '../../lib/dates';
import { useRecords } from '../../lib/records';
import { AREA_INFO, useRecordTypes } from '../../lib/recordTypes';
import { deleteUploaded, openUploaded } from '../../lib/storage';
import RecordForm from './RecordForm';
import ManageTypes from './ManageTypes';
import type { RecordArea, RecordEntry, Resident } from '../../types';

interface Props {
  resident: Resident;
  area: RecordArea;
  programNo: number;
  canEdit: boolean;
  /** Seeing the records of a closed program: nothing can be added or changed. */
  readOnly?: boolean;
}

const monthLabel = (iso: string) =>
  new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, 1).toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });

/** Timeline of dated records with files, plus a folder view that groups them by type. */
export default function RecordsPanel({ resident, area, programNo, canEdit, readOnly }: Props) {
  const { profile } = useAuth();
  const info = AREA_INFO[area];
  const allTypes = useRecordTypes()[area];
  const { records, loading, error } = useRecords(resident.id, area, programNo);
  const [view, setView] = useState<'timeline' | 'folders'>('timeline');
  const [folder, setFolder] = useState<string | null>(null);
  const [editing, setEditing] = useState<RecordEntry | 'new' | null>(null);
  const [managing, setManaging] = useState(false);
  const [problem, setProblem] = useState('');

  const isAdmin = profile?.role === 'admin';
  const mayEdit = canEdit && !readOnly;

  // Folders: every visible type, plus any type that has records but was hidden or removed later.
  const folders = useMemo(() => {
    const map = new Map<string, { id: string; name: string; items: RecordEntry[] }>();
    allTypes.filter((x) => !x.hidden).forEach((x) => map.set(x.id, { id: x.id, name: x.name, items: [] }));
    for (const r of records) {
      const f = map.get(r.typeId) ?? { id: r.typeId, name: allTypes.find((x) => x.id === r.typeId)?.name ?? r.typeName, items: [] };
      f.items.push(r);
      map.set(r.typeId, f);
    }
    return [...map.values()].sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
  }, [allTypes, records]);

  const shown = folder ? records.filter((r) => r.typeId === folder) : records;
  const openFolder = folders.find((f) => f.id === folder);
  const typeName = (r: RecordEntry) => allTypes.find((x) => x.id === r.typeId)?.name ?? r.typeName;

  async function remove(r: RecordEntry) {
    if (!profile) return;
    if (!window.confirm(`Delete this ${typeName(r)} record from ${formatDate(r.date)}? This cannot be undone.`)) return;
    try {
      for (const f of r.files ?? []) await deleteUploaded(f.path);
      await deleteDoc(doc(db, 'residents', resident.id, info.collection, r.id));
      await logActivity(profile, `Deleted ${area} record`, `${resident.fullName}: ${typeName(r)} (${r.date})`);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Could not delete.');
    }
  }

  const grouped = useMemo(() => {
    const out: { month: string; items: RecordEntry[] }[] = [];
    for (const r of shown) {
      const m = monthLabel(r.date);
      const last = out[out.length - 1];
      if (last && last.month === m) last.items.push(r);
      else out.push({ month: m, items: [r] });
    }
    return out;
  }, [shown]);

  return (
    <section className="card records">
      <div className="card-head">
        <h2 className="card-title">{info.title}</h2>
        <div className="card-actions tight">
          {isAdmin && !readOnly && (
            <button className="btn small" onClick={() => setManaging(true)}>
              <Settings2 size={14} aria-hidden /> Record types
            </button>
          )}
          {mayEdit && (
            <button className="btn small primary" onClick={() => setEditing('new')}>
              <Plus size={14} aria-hidden /> Add record
            </button>
          )}
        </div>
      </div>

      <div className="view-toggle" role="group" aria-label="View">
        <button className={view === 'timeline' ? 'on' : undefined} aria-pressed={view === 'timeline'} onClick={() => { setView('timeline'); setFolder(null); }}>
          <List size={14} aria-hidden /> Timeline
        </button>
        <button className={view === 'folders' ? 'on' : undefined} aria-pressed={view === 'folders'} onClick={() => setView('folders')}>
          <FolderOpen size={14} aria-hidden /> Folders
        </button>
      </div>

      {(error || problem) && <div className="error">{error || problem}</div>}

      {loading ? (
        <Spinner />
      ) : view === 'folders' && !folder ? (
        <div className="folder-grid">
          {folders.map((f) => (
            <button key={f.id} className="folder-card" onClick={() => setFolder(f.id)}>
              <FolderOpen size={20} aria-hidden />
              <strong>{f.name}</strong>
              <span className="muted small-text">
                {f.items.length === 0 ? 'Empty' : `${f.items.length} record${f.items.length === 1 ? '' : 's'} · latest ${formatDate(f.items[0]!.date)}`}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <>
          {folder && (
            <p>
              <button className="text-link" onClick={() => setFolder(null)}>
                <ArrowLeft size={14} aria-hidden /> All folders
              </button>{' '}
              <strong>{openFolder?.name}</strong>
              {mayEdit && (
                <>
                  {' '}
                  <button className="btn small" onClick={() => setEditing('new')}>
                    <Plus size={14} aria-hidden /> Add to this folder
                  </button>
                </>
              )}
            </p>
          )}
          {shown.length === 0 ? (
            <EmptyState
              icon={FolderOpen}
              title={folder ? 'This folder is empty' : 'Nothing here yet'}
              text={folder ? 'Records of this type will appear here.' : info.empty}
            />
          ) : (
            <div className="rec-timeline">
              {grouped.map((g) => (
                <div key={g.month} className="rec-month">
                  <h3>{g.month}</h3>
                  <ul>
                    {g.items.map((r) => (
                      <li key={r.id} className="rec-item">
                        <div className="rec-date">{formatDate(r.date)}</div>
                        <div className="rec-body">
                          <div className="rec-head">
                            <span className="pill grey">{typeName(r)}</span>
                            {mayEdit && (
                              <span className="contact-actions">
                                <button className="icon-btn" aria-label={`Edit ${typeName(r)} record`} onClick={() => setEditing(r)}>
                                  <Pencil size={15} aria-hidden />
                                </button>
                                {isAdmin && (
                                  <button className="icon-btn" aria-label={`Delete ${typeName(r)} record`} onClick={() => void remove(r)}>
                                    <Trash2 size={15} aria-hidden />
                                  </button>
                                )}
                              </span>
                            )}
                          </div>
                          {r.note && <p className="rec-note">{r.note}</p>}
                          {(r.files ?? []).length > 0 && (
                            <ul className="file-list">
                              {r.files.map((f) => (
                                <li key={f.path}>
                                  <Paperclip size={14} aria-hidden />
                                  <button className="text-link file-name" onClick={() => openUploaded(f).catch((e) => setProblem(e.message))}>
                                    {f.name}
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                          <span className="muted small-text">
                            Added by {r.createdBy}
                            {r.updatedBy ? ` · edited by ${r.updatedBy}` : ''}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {editing && (
        <RecordForm
          resident={resident}
          area={area}
          programNo={programNo}
          types={allTypes}
          existing={editing === 'new' ? undefined : editing}
          presetTypeId={folder ?? undefined}
          onClose={() => setEditing(null)}
        />
      )}
      {managing && <ManageTypes area={area} types={allTypes} onClose={() => setManaging(false)} />}
    </section>
  );
}
