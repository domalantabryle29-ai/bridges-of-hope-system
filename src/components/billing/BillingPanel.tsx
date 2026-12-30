import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ban, FileText, Plus, ReceiptText, Wallet } from 'lucide-react';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { Badge, EmptyState, Spinner } from '../ui';
import PaymentModal from './PaymentModal';
import { logActivity } from '../../lib/activity';
import { DEFAULT_RATES, STATUS_INFO, account, accountStatus, dueText, nextBill, peso } from '../../lib/billing';
import { formatDate } from '../../lib/dates';
import { ordinal } from '../../lib/programs';
import { useSetting } from '../../lib/settings';
import { useCollection } from '../../lib/useCollection';
import type { Bill, Payment, Resident } from '../../types';

/** A resident's bills, payments and balance. Administrators only. */
export default function BillingPanel({ resident }: { resident: Resident }) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const { data: allBills, loading, error: loadError } = useCollection<Bill>('bills');
  const { data: allPayments, loading: payLoading } = useCollection<Payment>('payments');
  const { value: rates, loading: ratesLoading } = useSetting('billing', DEFAULT_RATES);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const bills = useMemo(() => allBills.filter((b) => b.residentId === resident.id), [allBills, resident.id]);
  const payments = useMemo(
    () => allPayments.filter((p) => p.residentId === resident.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [allPayments, resident.id],
  );
  const acc = useMemo(() => account(bills, payments), [bills, payments]);

  if (!profile) return null;
  if (loading || payLoading || ratesLoading) return <Spinner />;
  const status = accountStatus(acc);
  const draft = nextBill(resident, bills, rates, profile.name);

  async function create() {
    if (!profile) return;
    setBusy(true);
    setError('');
    try {
      const ref = doc(db, 'bills', draft.id);
      if (!(await getDoc(ref)).exists()) {
        await setDoc(ref, draft);
        await logActivity(profile, 'Created a bill', `${resident.fullName}: month ${draft.monthNo}`);
      }
      navigate(`/billing/${draft.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the bill.');
      setBusy(false);
    }
  }

  async function voidPayment(p: Payment) {
    if (!profile) return;
    const reason = window.prompt(`Cancel this payment of ${peso(p.amount)}? It stays in the record, marked as cancelled. Reason:`);
    if (reason === null) return;
    if (!reason.trim()) return setError('A reason is needed to cancel a payment.');
    try {
      await updateDoc(doc(db, 'payments', p.id), { voided: { by: profile.name, at: new Date().toISOString(), reason: reason.trim() } });
      await logActivity(profile, 'Cancelled a payment', `${resident.fullName}: ${peso(p.amount)} (${reason.trim()})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel the payment.');
    }
  }

  return (
    <>
      <section className="card">
        <div className="card-head wrap-head">
          <h2 className="card-title">Billing</h2>
          <div className="card-actions tight">
            <button className="btn small" onClick={() => void create()} disabled={busy || resident.status !== 'active'}>
              <Plus size={14} aria-hidden /> Bill for month {draft.monthNo}
            </button>
            <button className="btn small primary" onClick={() => setPaying(true)}>
              <Wallet size={14} aria-hidden /> Record payment
            </button>
          </div>
        </div>

        <div className="money-strip">
          <div>
            <small>Balance</small>
            <strong className={acc.late > 0 ? 'late' : undefined}>{peso(acc.balance)}</strong>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
          <div>
            <small>Total billed</small>
            <strong>{peso(acc.billed)}</strong>
          </div>
          <div>
            <small>Total paid</small>
            <strong>{peso(acc.paid)}</strong>
          </div>
          <div>
            <small>{acc.credit > 0 ? 'Extra paid' : 'Next due'}</small>
            <strong>{acc.credit > 0 ? peso(acc.credit) : acc.next ? formatDate(acc.next.bill.dueDate) : '-'}</strong>
            {acc.next && <span className="muted small-text">{dueText(acc.next.bill.dueDate)}</span>}
          </div>
        </div>
        {(error || loadError) && <div className="error">{error || loadError}</div>}

        {acc.bills.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No bills yet" text={`Create the bill for month 1. It starts with the standard rates (${peso(rates.treatmentFee - rates.discount + rates.medicalFee)}).`} />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Covers</th>
                  <th>Due</th>
                  <th className="num">Total</th>
                  <th className="num">Paid</th>
                  <th className="num">Left</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {[...acc.bills].reverse().map((v) => (
                  <tr key={v.bill.id}>
                    <td>
                      <Link to={`/billing/${v.bill.id}`} className="strong">
                        Month {v.bill.monthNo}
                      </Link>
                      {v.bill.programNo > 1 && <span className="muted small-text"> · {ordinal(v.bill.programNo)} program</span>}
                    </td>
                    <td>
                      {formatDate(v.bill.periodStart)} to {formatDate(v.bill.periodEnd)}
                    </td>
                    <td>{formatDate(v.bill.dueDate)}</td>
                    <td className="num">{peso(v.total)}</td>
                    <td className="num">{peso(v.paid)}</td>
                    <td className="num">{peso(v.left)}</td>
                    <td>
                      <Badge tone={STATUS_INFO[v.status].tone}>{STATUS_INFO[v.status].label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <h2 className="card-title">Payments</h2>
        {payments.length === 0 ? (
          <EmptyState icon={FileText} title="No payments yet" text="Full, partial and down payments are listed here." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th className="num">Amount</th>
                  <th>Paid by</th>
                  <th>Reference</th>
                  <th>Received by</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className={p.voided ? 'voided' : undefined}>
                    <td>{formatDate(p.date)}</td>
                    <td className="num strong">{peso(p.amount)}</td>
                    <td>
                      {p.method}
                      {p.note && <span className="muted small-text"> · {p.note}</span>}
                    </td>
                    <td>{p.reference || '-'}</td>
                    <td>{p.receivedBy}</td>
                    <td>
                      {p.voided ? (
                        <span className="muted small-text">
                          Cancelled by {p.voided.by}: {p.voided.reason}
                        </span>
                      ) : (
                        <button className="icon-btn" aria-label={`Cancel payment of ${peso(p.amount)}`} title="Cancel this payment" onClick={() => void voidPayment(p)}>
                          <Ban size={15} aria-hidden />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {paying && <PaymentModal resident={resident} account={acc} onClose={() => setPaying(false)} />}
    </>
  );
}
