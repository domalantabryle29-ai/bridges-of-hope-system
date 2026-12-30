import { useState } from 'react';
import { Eye, EyeOff, Plus } from 'lucide-react';
import { Modal } from '../ui';
import { useAuth } from '../../auth/AuthContext';
import { logActivity } from '../../lib/activity';
import { saveRecordTypes, type TypeList } from '../../lib/recordTypes';
import type { RecordType } from '../../types';

/** Administrators rename, hide and add record types. Old records keep the name they were saved with. */
export default function ManageTypes({ area, types, onClose }: { area: TypeList; types: RecordType[]; onClose: () => void }) {
  const { profile } = useAuth();
  const [list, setList] = useState<RecordType[]>(types);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const rename = (id: string, v: string) => setList(list.map((x) => (x.id === id ? { ...x, name: v } : x)));
  const toggle = (id: string) => setList(list.map((x) => (x.id === id ? { ...x, hidden: !x.hidden } : x)));
  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (list.some((x) => x.name.toLowerCase() === n.toLowerCase())) return setError('That type already exists.');
    setList([...list, { id: `t${Date.now()}`, name: n }]);
    setName('');
    setError('');
  };

  async function save() {
    if (!profile) return;
    if (list.some((x) => !x.name.trim())) return setError('Every type needs a name.');
    setBusy(true);
    try {
      await saveRecordTypes(area, list.map((x) => ({ id: x.id, name: x.name.trim(), ...(x.hidden ? { hidden: true } : {}) })));
      await logActivity(profile, area === 'steps' ? 'Changed the program steps list' : `Changed ${area} record types`, `${list.length} types`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title={area === 'steps' ? 'Program steps' : `${area === 'medical' ? 'Medical' : 'Program'} record types`} onClose={onClose}>
      <div className="form-stack">
        <p className="muted small-text">These are the choices staff can pick from. Hiding one keeps the old records but removes it from new ones.</p>
        <ul className="type-list">
          {list.map((x) => (
            <li key={x.id} className={x.hidden ? 'hidden-type' : undefined}>
              <input aria-label="Type name" value={x.name} onChange={(e) => rename(x.id, e.target.value)} />
              <button type="button" className="icon-btn" onClick={() => toggle(x.id)} aria-label={x.hidden ? `Show ${x.name}` : `Hide ${x.name}`}>
                {x.hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
        <div className="upload-row">
          <input
            aria-label="New type name"
            placeholder="New type, e.g. Dental check"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
          />
          <button type="button" className="btn small" onClick={add}>
            <Plus size={14} aria-hidden /> Add type
          </button>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : 'Save types'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
