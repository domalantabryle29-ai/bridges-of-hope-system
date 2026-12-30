import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Luggage, Plus, Printer } from 'lucide-react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import AmountInput from '../billing/AmountInput';
import { EmptyState, Field, Modal, Spinner } from '../ui';
import StockTable from './StockTable';
import { StockCardModal, StockItemModal, StockMoveModal, type Owner } from './StockModals';
import { logActivity } from '../../lib/activity';
import { today } from '../../lib/dates';
import { BELONGING_GROUPS, belongingsOf, itemRef, movesCollection, thingsToBring } from '../../lib/stock';
import { useResidentCollection } from '../../lib/useResidentCollection';
import type { Resident, StockItem, StockMove } from '../../types';

/** What a resident brought, what came in later and what was used, from the "Things to bring" paper. */
export default function Belongings({ resident, programNo, canEdit }: { resident: Resident; programNo: number; canEdit: boolean }) {
  const { data, loading, error } = useResidentCollection<StockItem>(resident.id, 'belongings');
  const [first, setFirst] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<StockItem | null>(null);
  const [card, setCard] = useState<StockItem | null>(null);
  const [move, setMove] = useState<{ item: StockItem; type: StockMove['type'] } | null>(null);
  const owner: Owner = { place: belongingsOf(resident.id), who: resident.fullName, facility: false };

  const items = useMemo(
    () => data.filter((i) => (i.programNo ?? 1) === programNo).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)),
    [data, programNo],
  );

  return (
    <section className="card">
      <div className="card-head wrap-head">
        <h2 className="card-title">Belongings</h2>
        <div className="card-actions tight">
          <Link className="btn small" to={`/print/${resident.id}/belongings?program=${programNo}`} target="_blank" rel="noopener">
            <Printer size={14} aria-hidden /> Print
          </Link>
          {canEdit && items.length > 0 && (
            <button className="btn small primary" onClick={() => setAdding(true)}>
              <Plus size={14} aria-hidden /> Add item
            </button>
          )}
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {loading ? (
        <Spinner />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Luggage}
          title="No belongings listed yet"
          text='Start with the "Things to bring" list and enter what the resident actually brought.'
          actions={
            canEdit ? (
              <button className="btn primary small" onClick={() => setFirst(true)}>
                <Plus size={14} aria-hidden /> Record what was brought
              </button>
            ) : undefined
          }
        />
      ) : (
        [...new Set([...BELONGING_GROUPS, ...items.map((i) => i.category)])].map((g) => {
          const list = items.filter((i) => i.category === g);
          return list.length ? (
            <div key={g} className="stock-group">
              <h3>{g}</h3>
              <StockTable items={list} canEdit={canEdit} facility={false} onMove={(item, type) => setMove({ item, type })} onCard={setCard} onEdit={setEditing} />
            </div>
          ) : null;
        })
      )}
      {first && <FirstDelivery resident={resident} programNo={programNo} onClose={() => setFirst(false)} />}
      {move && <StockMoveModal owner={owner} {...move} onClose={() => setMove(null)} />}
      {card && <StockCardModal owner={owner} item={card} onClose={() => setCard(null)} />}
      {(adding || editing) && (
        <StockItemModal
          owner={owner}
          item={editing ?? undefined}
          groups={BELONGING_GROUPS.map((g) => ({ key: g, label: g }))}
          preset="Other"
          programNo={programNo}
          existing={items}
          onClose={() => {
            setAdding(false);
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}

function FirstDelivery({ resident, programNo, onClose }: { resident: Resident; programNo: number; onClose: () => void }) {
  const { profile } = useAuth();
  const list = thingsToBring(resident.sex);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [date, setDate] = useState(today());
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!date || date > today()) return setError('The date cannot be in the future.');
    setBusy(true);
    setError('');
    try {
      const place = belongingsOf(resident.id);
      const at = new Date().toISOString();
      const batch = writeBatch(db);
      list.forEach((t, order) => {
        const n = qty[t.key] ?? 0;
        const id = `${programNo}_${t.key}`;
        batch.set(itemRef(place, id), {
          name: t.name,
          category: t.category,
          unit: t.unit,
          qty: n,
          min: t.bring,
          note: t.note ?? '',
          lastIn: n > 0 ? { qty: n, date } : null,
          lastOut: null,
          programNo,
          order,
          hidden: false,
        });
        if (n > 0) {
          batch.set(doc(movesCollection(place)), {
            itemId: id,
            itemName: t.name,
            type: 'in',
            change: n,
            balance: n,
            date,
            reason: 'Brought on admission',
            by: profile.name,
            at,
          });
        }
      });
      await batch.commit();
      await logActivity(profile, 'Recorded belongings', `${resident.fullName}: ${Object.values(qty).filter((n) => n > 0).length} of ${list.length} items brought`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  return (
    <Modal title="What was brought" onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <div className="bring-top">
          <Field label="Date received">
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <button
            type="button"
            className="btn small"
            onClick={() => {
              setQty(Object.fromEntries(list.map((t) => [t.key, t.bring])));
              setRound(round + 1);
            }}
          >
            Fill in the complete list
          </button>
        </div>
        {['Essentials', 'Beddings', 'Clothing'].map((g) => (
          <fieldset key={g} className="plain">
            <legend>{g}</legend>
            <ul className="bring-list">
              {list
                .filter((t) => t.category === g)
                .map((t) => (
                  <li key={t.key}>
                    <span>
                      <strong>{t.name}</strong>
                      {t.note && <span className="muted small-text block">{t.note}</span>}
                    </span>
                    <AmountInput key={round} label={`${t.name}, how many`} value={qty[t.key] ?? 0} onChange={(n) => setQty((q) => ({ ...q, [t.key]: n }))} />
                    <span className="muted small-text">
                      of {t.bring} {t.unit}
                    </span>
                  </li>
                ))}
            </ul>
          </fieldset>
        ))}
        <p className="muted small-text">Mark every item with the resident&apos;s first name. Items that are not allowed go back to the family.</p>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save belongings'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
