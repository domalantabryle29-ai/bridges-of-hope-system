import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Lock, LockOpen, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { deleteDoc, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import AmountInput from '../components/billing/AmountInput';
import { Badge, Empty, Field, PageHeader, Spinner } from '../components/ui';
import { logActivity } from '../lib/activity';
import { CATEGORIES, DEFAULT_RATES, billTotal, chargeTotal, lineTotal, money, peso } from '../lib/billing';
import { formatDate, today } from '../lib/dates';
import { useSetting } from '../lib/settings';
import type { Bill, BillLine, Charge, ChargeCategory } from '../types';

const LINES: { key: 'treatment' | 'medical' | 'pickup'; label: string }[] = [
  { key: 'treatment', label: 'Treatment fee' },
  { key: 'medical', label: 'Medical fee' },
  { key: 'pickup', label: 'Pick up' },
];

/** Edit one month's bill, laid out like the paper billing record. */
export default function BillEditor() {
  const { billId } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { value: rates } = useSetting('billing', DEFAULT_RATES);
  const [saved, setSaved] = useState<Bill | null | undefined>(undefined);
  const [bill, setBill] = useState<Bill | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!billId) return;
    return onSnapshot(
      doc(db, 'bills', billId),
      (snap) => setSaved(snap.exists() ? { ...(snap.data() as Bill), id: snap.id } : null),
      () => setSaved(null),
    );
  }, [billId]);
  // Follow the saved bill until someone starts typing.
  useEffect(() => {
    if (saved && !dirty) setBill(saved);
  }, [saved, dirty]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!profile) return null;
  if (saved === undefined || (saved && !bill)) return <Spinner />;
  if (saved === null || !bill) return <Empty text="Bill not found." />;

  const locked = !!saved.approvedBy;
  const change = (p: Partial<Bill>) => {
    setBill({ ...bill, ...p });
    setDirty(true);
    setFlash('');
  };
  const setLine = (k: (typeof LINES)[number]['key'], p: Partial<BillLine>) => change({ [k]: { ...bill[k], ...p } });
  const setCharge = (id: string, p: Partial<Charge>) => change({ charges: bill.charges.map((c) => (c.id === id ? { ...c, ...p } : c)) });
  const addCharge = (category: ChargeCategory, presetId?: string) => {
    const p = rates.presets.find((x) => x.id === presetId);
    change({ charges: [...bill.charges, { id: `c${Date.now()}`, date: today(), category, item: p?.item ?? '', qty: 1, unitPrice: p?.price ?? 0 }] });
  };
  const chargesTotal = money(bill.charges.reduce((n, c) => n + chargeTotal(c), 0));

  async function save(extra: Partial<Bill> = {}, action = 'Edited a bill') {
    if (!profile || !bill) return false;
    for (const l of LINES) if (bill[l.key].discount > bill[l.key].amount) return fail(`${l.label}: the discount is bigger than the amount.`);
    if (bill.charges.some((c) => !c.item.trim())) return fail('Every charge needs a name.');
    if (bill.charges.some((c) => !(c.qty > 0))) return fail('Every charge needs a quantity above 0.');
    if (!bill.dueDate) return fail('Enter the due date.');
    setBusy(true);
    setError('');
    try {
      await updateDoc(doc(db, 'bills', bill.id), {
        treatment: bill.treatment,
        medical: bill.medical,
        pickup: bill.pickup,
        charges: bill.charges.map((c) => ({ ...c, item: c.item.trim() })),
        dueDate: bill.dueDate,
        ...extra,
      });
      await logActivity(profile, action, `${bill.residentName}: month ${bill.monthNo}, ${peso(billTotal(bill))}`);
      setDirty(false);
      setFlash('Saved.');
      return true;
    } catch (err) {
      return fail(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }
  function fail(msg: string) {
    setError(msg);
    return false;
  }

  async function reopen() {
    if (!profile || !window.confirm('Open this bill for editing again? The approval will be removed.')) return;
    await updateDoc(doc(db, 'bills', bill!.id), { approvedBy: null, approvedAt: null });
    await logActivity(profile, 'Reopened a bill', `${bill!.residentName}: month ${bill!.monthNo}`);
  }

  async function remove() {
    if (!profile || !window.confirm('Delete this bill? Payments are kept and will apply to the other bills.')) return;
    await deleteDoc(doc(db, 'bills', bill!.id));
    await logActivity(profile, 'Deleted a bill', `${bill!.residentName}: month ${bill!.monthNo}, ${peso(billTotal(bill!))}`);
    navigate(`/residents/${bill!.residentId}?tab=admin&view=billing`);
  }

  return (
    <>
      <p>
        <Link to={`/residents/${bill.residentId}?tab=admin&view=billing`} className="back-link">
          <ArrowLeft size={16} aria-hidden /> {bill.residentName}
        </Link>
      </p>
      <PageHeader
        title={`Bill for month ${bill.monthNo}`}
        subtitle={`${formatDate(bill.periodStart)} to ${formatDate(bill.periodEnd)}`}
        actions={
          <Link className="btn" to={`/print/bill/${bill.id}`} target="_blank" rel="noopener" onClick={() => dirty && setError('Save first to print your latest changes.')}>
            <Printer size={16} aria-hidden /> Print
          </Link>
        }
      />
      {locked && (
        <div className="notice info" role="status">
          <Lock size={16} aria-hidden />
          <span>
            Approved by {saved.approvedBy} on {formatDate(saved.approvedAt ?? '')}. It is locked.{' '}
            <button className="text-link" onClick={() => void reopen()}>
              <LockOpen size={13} aria-hidden /> Open for editing
            </button>
          </span>
        </div>
      )}

      <section className="card">
        <h2 className="card-title">Fees</h2>
        <div className="table-wrap">
          <table className="edit-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Remarks</th>
                <th className="num">Amount</th>
                <th className="num">Discount</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {LINES.map((l) => (
                <tr key={l.key}>
                  <td className="strong">{l.label}</td>
                  <td>
                    <input aria-label={`${l.label} remarks`} disabled={locked} value={bill[l.key].remarks} onChange={(e) => setLine(l.key, { remarks: e.target.value })} />
                  </td>
                  <td>
                    <AmountInput label={`${l.label} amount`} disabled={locked} value={bill[l.key].amount} onChange={(n) => setLine(l.key, { amount: n })} />
                  </td>
                  <td>
                    <AmountInput label={`${l.label} discount`} disabled={locked} value={bill[l.key].discount} onChange={(n) => setLine(l.key, { discount: n })} />
                  </td>
                  <td className="num strong">{peso(lineTotal(bill[l.key]))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2 className="card-title">Other charges</h2>
        {CATEGORIES.map((cat) => {
          const list = bill.charges.filter((c) => c.category === cat.key);
          const presets = rates.presets.filter((p) => p.category === cat.key);
          return (
            <div key={cat.key} className="charge-group">
              <div className="charge-head">
                <h3>{cat.label}</h3>
                {!locked && (
                  <div className="card-actions tight">
                    {presets.map((p) => (
                      <button key={p.id} className="btn small" onClick={() => addCharge(cat.key, p.id)}>
                        <Plus size={14} aria-hidden /> {p.item}
                      </button>
                    ))}
                    <button className="btn small" onClick={() => addCharge(cat.key)}>
                      <Plus size={14} aria-hidden /> Other
                    </button>
                  </div>
                )}
              </div>
              {list.map((c) => (
                <div key={c.id} className="charge-row">
                  <Field label="Date">
                    <input type="date" disabled={locked} value={c.date} onChange={(e) => setCharge(c.id, { date: e.target.value })} />
                  </Field>
                  <Field label="Item">
                    <input disabled={locked} value={c.item} onChange={(e) => setCharge(c.id, { item: e.target.value })} />
                  </Field>
                  <Field label="Quantity">
                    <AmountInput label="Quantity" disabled={locked} value={c.qty} onChange={(n) => setCharge(c.id, { qty: n })} />
                  </Field>
                  <Field label="Unit price">
                    <AmountInput label="Unit price" disabled={locked} value={c.unitPrice} onChange={(n) => setCharge(c.id, { unitPrice: n })} />
                  </Field>
                  <strong className="charge-total">{peso(chargeTotal(c))}</strong>
                  {!locked && (
                    <button className="icon-btn" aria-label={`Remove ${c.item || 'charge'}`} onClick={() => change({ charges: bill.charges.filter((x) => x.id !== c.id) })}>
                      <Trash2 size={15} aria-hidden />
                    </button>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </section>

      <section className="card bill-total">
        <Field label="Due date">
          <input type="date" disabled={locked} value={bill.dueDate} onChange={(e) => change({ dueDate: e.target.value })} />
        </Field>
        <dl>
          <div>
            <dt>Fees</dt>
            <dd>{peso(billTotal({ ...bill, charges: [] }))}</dd>
          </div>
          <div>
            <dt>Other charges</dt>
            <dd>{peso(chargesTotal)}</dd>
          </div>
          <div className="grand">
            <dt>Total for this month</dt>
            <dd>{peso(billTotal(bill))}</dd>
          </div>
        </dl>
      </section>

      {error && <div className="error">{error}</div>}
      <div className="form-actions wrap">
        {flash && (
          <span className="ok" role="status">
            <Check size={16} aria-hidden /> {flash}
          </span>
        )}
        {dirty && <Badge tone="warning">Not saved yet</Badge>}
        {!locked && (
          <>
            <button className="btn" onClick={() => void remove()} disabled={busy}>
              <Trash2 size={16} aria-hidden /> Delete bill
            </button>
            <button className="btn" onClick={() => void save()} disabled={busy || !dirty}>
              <Save size={16} aria-hidden /> Save
            </button>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => void save({ approvedBy: profile.name, approvedAt: new Date().toISOString() }, 'Approved a bill')}
            >
              <Lock size={16} aria-hidden /> Save and approve
            </button>
          </>
        )}
      </div>
    </>
  );
}
