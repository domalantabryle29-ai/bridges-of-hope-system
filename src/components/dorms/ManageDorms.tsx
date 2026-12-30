import { useState } from 'react';
import { ArrowLeft, Pencil, Plus, Trash2 } from 'lucide-react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { Field, Modal } from '../ui';
import { logActivity } from '../../lib/activity';
import { BUNKS, bedName, dormOf, makeBeds, occupant } from '../../lib/dorms';
import type { Bunk, Dorm, Resident } from '../../types';

/** Administrators add dorms, rename them, open or close them, and set their beds. */
export default function ManageDorms({ dorms, seniorAge, residents, onClose }: { dorms: Dorm[]; seniorAge: number; residents: Resident[]; onClose: () => void }) {
  const { profile } = useAuth();
  const [list, setList] = useState<Dorm[]>(dorms);
  const [age, setAge] = useState(String(seniorAge));
  const [openId, setOpenId] = useState<string | null>(null);
  const [bunks, setBunks] = useState('1');
  const [levels, setLevels] = useState('Upper,Middle,Lower');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const d = list.find((x) => x.id === openId);
  const active = residents.filter((r) => r.status === 'active');
  const inDorm = (x: Dorm) => active.filter((r) => dormOf(r, dorms)?.id === x.id).length;

  const patch = (p: Partial<Dorm>) => setList(list.map((x) => (x.id === openId ? { ...x, ...p } : x)));

  function addBunks() {
    if (!d) return;
    const n = Math.floor(Number(bunks));
    if (!(n >= 1 && n <= 30)) return setError('Enter 1 to 30 bunks.');
    const used = d.beds.map((b) => Number(b.label.match(/\d+/)?.[0] ?? 0));
    patch({ beds: [...d.beds, ...makeBeds(n, levels.split(',') as Bunk[], Math.max(0, ...used) + 1)] });
    setError('');
  }

  async function save() {
    if (!profile) return;
    const names = list.map((x) => x.name.trim().toLowerCase());
    if (names.some((n) => !n)) return setError('Every dorm needs a name.');
    if (new Set(names).size !== names.length) return setError('Two dorms have the same name.');
    if (!(Number(age) >= 18)) return setError('Enter an age for the lower bunk rule.');
    setBusy(true);
    try {
      const clean = list.map((x) => ({ ...x, name: x.name.trim(), beds: x.beds.map((b) => ({ ...b, label: b.label.trim() || 'Bed' })) }));
      const batch = writeBatch(db);
      batch.set(doc(db, 'settings', 'dorms'), { list: clean, seniorAge: Number(age) }, { merge: true });
      // Residents keep a copy of the dorm and bed names, so renaming updates them too.
      for (const r of active) {
        const home = dormOf(r, dorms);
        const next = home && clean.find((x) => x.id === home.id);
        if (!next) continue;
        const bed = next.beds.find((b) => b.id === r.bedId);
        const want = { room: next.name, dormId: next.id, ...(bed ? { bedLabel: bed.label, bunk: bed.position } : {}) };
        if (r.room !== want.room || r.dormId !== want.dormId || (bed && (r.bedLabel !== bed.label || r.bunk !== bed.position))) {
          batch.update(doc(db, 'residents', r.id), want);
        }
      }
      await batch.commit();
      await logActivity(profile, 'Changed the dorm setup', `${clean.length} dorms, ${clean.reduce((n, x) => n + x.beds.length, 0)} beds`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title={d ? d.name || 'New dorm' : 'Dorms and beds'} onClose={onClose}>
      <div className="form-stack">
        {d ? (
          <>
            <button type="button" className="text-link" onClick={() => setOpenId(null)}>
              <ArrowLeft size={14} aria-hidden /> All dorms
            </button>
            <div className="form-grid">
              <Field label="Name">
                <input value={d.name} onChange={(e) => patch({ name: e.target.value })} />
              </Field>
              <Field label="For">
                <select value={d.sex} onChange={(e) => patch({ sex: e.target.value as Dorm['sex'] })}>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Any">Anyone</option>
                </select>
              </Field>
            </div>
            <label className="check-row">
              <input type="checkbox" checked={d.open} onChange={(e) => patch({ open: e.target.checked })} />
              Open for residents
            </label>
            <div>
              <strong>{d.beds.length} beds</strong>
              <ul className="type-list">
                {d.beds.map((b) => {
                  const who = occupant(active, d.id, b.id);
                  return (
                    <li key={b.id}>
                      <input
                        aria-label={`Name of ${bedName(b)}`}
                        value={b.label}
                        onChange={(e) => patch({ beds: d.beds.map((x) => (x.id === b.id ? { ...x, label: e.target.value } : x)) })}
                      />
                      <select
                        aria-label={`Position of ${bedName(b)}`}
                        value={b.position}
                        onChange={(e) => patch({ beds: d.beds.map((x) => (x.id === b.id ? { ...x, position: e.target.value as Bunk } : x)) })}
                      >
                        {BUNKS.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="icon-btn"
                        disabled={!!who}
                        title={who ? `${who.fullName} is in this bed` : undefined}
                        aria-label={`Remove ${bedName(b)}`}
                        onClick={() => patch({ beds: d.beds.filter((x) => x.id !== b.id) })}
                      >
                        <Trash2 size={15} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="upload-row">
              <input className="tiny" inputMode="numeric" aria-label="How many bunks to add" value={bunks} onChange={(e) => setBunks(e.target.value)} />
              <select className="auto" aria-label="Kind of bunk" value={levels} onChange={(e) => setLevels(e.target.value)}>
                <option value="Upper,Middle,Lower">triple bunks</option>
                <option value="Upper,Lower">double bunks</option>
                <option value="Single">single beds</option>
              </select>
              <button type="button" className="btn small" onClick={addBunks}>
                <Plus size={14} aria-hidden /> Add
              </button>
            </div>
          </>
        ) : (
          <>
            <ul className="plain-rows">
              {list.map((x) => (
                <li key={x.id}>
                  <span className="grow">
                    <strong>{x.name || 'New dorm'}</strong>
                    <span className="muted small-text">
                      {x.sex === 'Any' ? 'Anyone' : x.sex} · {x.beds.length} beds{x.open ? '' : ' · closed'}
                    </span>
                  </span>
                  <button className="icon-btn" aria-label={`Edit ${x.name}`} onClick={() => setOpenId(x.id)}>
                    <Pencil size={15} aria-hidden />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Remove ${x.name}`}
                    disabled={inDorm(x) > 0}
                    title={inDorm(x) > 0 ? 'Move its residents first' : undefined}
                    onClick={() => setList(list.filter((y) => y.id !== x.id))}
                  >
                    <Trash2 size={15} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn small"
              onClick={() => {
                const id = `dorm${Date.now()}`;
                setList([...list, { id, name: `Dorm ${list.length + 1}`, sex: 'Male', open: true, beds: makeBeds(2, ['Upper', 'Middle', 'Lower']) }]);
                setOpenId(id);
              }}
            >
              <Plus size={14} aria-hidden /> Add dorm
            </button>
            <Field label="Suggest a lower bunk from this age">
              <input className="tiny" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />
            </Field>
          </>
        )}
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : 'Save all dorms'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
