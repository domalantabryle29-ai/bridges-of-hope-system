import { useEffect, useState, type FormEvent } from 'react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import AmountInput from '../billing/AmountInput';
import { EmptyState, Field, Modal, Spinner } from '../ui';
import { ClipboardList } from 'lucide-react';
import { logActivity } from '../../lib/activity';
import { formatDate, today } from '../../lib/dates';
import { itemRef, itemsCollection, moveStock, type StockPlace } from '../../lib/stock';
import type { StockItem, StockMove } from '../../types';

export interface Owner {
  place: StockPlace;
  /** Shown in the activity log: the resident's name or "Facility stock". */
  who: string;
  facility: boolean;
}

const IN_REASONS = { facility: ['Bought', 'Donated', 'Returned', 'Other'], resident: ['Brought by family', 'Bought (assertion)', 'Other'] };
const OUT_REASONS = {
  facility: ['Used', 'Given to a dorm', 'Expired', 'Damaged or lost', 'Other'],
  resident: ['Used up', 'Returned to family (not allowed)', 'Damaged or lost', 'Other'],
};

/** Stock in, stock out, or a recount of one item. */
export function StockMoveModal({ owner, item, type: first, onClose }: { owner: Owner; item: StockItem; type: StockMove['type']; onClose: () => void }) {
  const { profile } = useAuth();
  const side = owner.facility ? 'facility' : 'resident';
  const [type, setType] = useState(first);
  const reasons = type === 'in' ? IN_REASONS[side] : type === 'out' ? OUT_REASONS[side] : ['Counted by hand'];
  const [reason, setReason] = useState(reasons[0]!);
  const [qty, setQty] = useState(0);
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = (t: StockMove['type']) => {
    setType(t);
    setReason((t === 'in' ? IN_REASONS[side] : t === 'out' ? OUT_REASONS[side] : ['Counted by hand'])[0]!);
    setError('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (type !== 'count' && !(qty > 0)) return setError('Enter how many.');
    if (!date || date > today()) return setError('The date cannot be in the future.');
    setBusy(true);
    setError('');
    try {
      const left = await moveStock(owner.place, item.id, { type, qty, date, reason, by: profile.name });
      const word = type === 'in' ? 'Stock in' : type === 'out' ? 'Stock out' : 'Recounted stock';
      await logActivity(profile, word, `${owner.who}: ${item.name}, ${qty} ${item.unit} (${left} now)`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title={item.name} onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <div className="view-toggle" role="group" aria-label="What happened">
          {(['in', 'out', 'count'] as const).map((t) => (
            <button key={t} type="button" className={type === t ? 'on' : undefined} aria-pressed={type === t} onClick={() => pick(t)}>
              {t === 'in' ? 'Stock in' : t === 'out' ? 'Stock out' : 'Recount'}
            </button>
          ))}
        </div>
        <p className="muted">
          In stock now:{' '}
          <strong>
            {item.qty} {item.unit}
          </strong>
        </p>
        <div className="form-grid">
          <Field label={type === 'count' ? `Actual count (${item.unit})` : `How many (${item.unit})`}>
            <AmountInput label="Quantity" value={qty} onChange={setQty} />
          </Field>
          <Field label="Date">
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <div className="full">
            <Field label="Reason">
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                {reasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** The stock card: every in, out and recount of one item. */
export function StockCardModal({ owner, item, onClose }: { owner: Owner; item: StockItem; onClose: () => void }) {
  const [moves, setMoves] = useState<StockMove[] | null>(null);
  const [error, setError] = useState('');
  const path = owner.place.moves.join('/');
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, path), where('itemId', '==', item.id)),
        (snap) => setMoves(snap.docs.map((d) => ({ ...(d.data() as StockMove), id: d.id })).sort((a, b) => b.at.localeCompare(a.at))),
        (err) => {
          setError(err.message);
          setMoves([]);
        },
      ),
    [path, item.id],
  );
  return (
    <Modal title={`Stock card: ${item.name}`} onClose={onClose}>
      {error && <div className="error">{error}</div>}
      {!moves ? (
        <Spinner />
      ) : moves.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Nothing recorded yet" text="Every stock in and stock out will be listed here." />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="num">In</th>
                <th className="num">Out</th>
                <th className="num">Balance</th>
                <th>Reason</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td>{formatDate(m.date)}</td>
                  <td className="num">{m.change > 0 ? m.change : ''}</td>
                  <td className="num">{m.change < 0 ? -m.change : ''}</td>
                  <td className="num strong">{m.balance}</td>
                  <td>{m.reason}</td>
                  <td>{m.by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

/** Add an item, or change its name, group, unit and minimum. */
export function StockItemModal({
  owner,
  item,
  groups,
  preset,
  programNo,
  existing,
  onClose,
}: {
  owner: Owner;
  item?: StockItem;
  groups: { key: string; label: string }[];
  preset?: string;
  programNo?: number;
  existing: StockItem[];
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category ?? preset ?? groups[0]!.key);
  const [unit, setUnit] = useState(item?.unit ?? 'pcs');
  const [min, setMin] = useState(item?.min ?? 0);
  const [note, setNote] = useState(item?.note ?? '');
  const [opening, setOpening] = useState(0);
  const [hidden, setHidden] = useState(!!item?.hidden);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const n = name.trim();
    if (!n) return setError('Enter the name of the item.');
    if (existing.some((x) => x.id !== item?.id && x.category === category && x.name.toLowerCase() === n.toLowerCase())) {
      return setError('This item is already on the list. Use Stock in instead.');
    }
    setBusy(true);
    setError('');
    try {
      const details = { name: n, category, unit: unit.trim() || 'pcs', min, note: note.trim() };
      if (item) {
        await updateDoc(itemRef(owner.place, item.id), { ...details, hidden });
        await logActivity(profile, 'Changed a stock item', `${owner.who}: ${n}`);
      } else {
        const ref = doc(itemsCollection(owner.place));
        await setDoc(ref, { ...details, qty: 0, lastIn: null, lastOut: null, hidden: false, order: 900, ...(programNo ? { programNo } : {}) });
        if (opening > 0) await moveStock(owner.place, ref.id, { type: 'in', qty: opening, date: today(), reason: 'Starting stock', by: profile.name });
        await logActivity(profile, 'Added a stock item', `${owner.who}: ${n}${opening ? ` (${opening} ${details.unit})` : ''}`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title={item ? 'Edit item' : 'Add item'} onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <div className="form-grid">
          <Field label="Item *">
            <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <Field label="Group">
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {groups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Unit">
            <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="pcs, box, kilo" />
          </Field>
          <Field label={owner.facility ? 'Warn when stock reaches' : 'How many to bring'}>
            <AmountInput label="Minimum" value={min} onChange={setMin} />
          </Field>
          {!item && (
            <Field label="In stock now">
              <AmountInput label="In stock now" value={opening} onChange={setOpening} />
            </Field>
          )}
          <Field label="Note">
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
        {item && owner.facility && (
          <label className="check-row">
            <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            No longer used (hide from the list)
          </label>
        )}
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save item'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
