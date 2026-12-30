import { useState, type FormEvent } from 'react';
import { addDoc, collection } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { Field, Modal } from '../ui';
import AmountInput from './AmountInput';
import { logActivity } from '../../lib/activity';
import { METHODS, money, peso, type Account } from '../../lib/billing';
import { formatDate, today } from '../../lib/dates';
import type { Resident } from '../../types';

/** Record a full or partial payment. It is applied to the oldest unpaid bill first. */
export default function PaymentModal({ resident, account, onClose }: { resident: Resident; account: Account; onClose: () => void }) {
  const { profile } = useAuth();
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState(METHODS[0]!);
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const left = money(account.balance - amount);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!(amount > 0)) return setError('Enter the amount received.');
    if (date > today()) return setError('The payment date cannot be in the future.');
    setBusy(true);
    setError('');
    try {
      await addDoc(collection(db, 'payments'), {
        residentId: resident.id,
        residentName: resident.fullName,
        date,
        amount: money(amount),
        method,
        reference: reference.trim(),
        note: note.trim(),
        receivedBy: profile.name,
        createdAt: new Date().toISOString(),
        voided: null,
      });
      await logActivity(profile, 'Recorded a payment', `${resident.fullName}: ${peso(amount)} (${method}, ${formatDate(date)})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the payment.');
      setBusy(false);
    }
  }

  return (
    <Modal title="Record a payment" onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <p className="muted">
          {resident.fullName} owes <strong>{peso(account.balance)}</strong>.
        </p>
        <div className="form-grid">
          <div>
            <Field label="Amount received *">
              <AmountInput key={account.balance} label="Amount received" value={amount} onChange={setAmount} />
            </Field>
            {account.balance > 0 && (
              <div className="quick">
                {account.next && account.next.left !== account.balance && (
                  <button type="button" className="text-link" onClick={() => setAmount(account.next!.left)}>
                    Oldest bill: {peso(account.next.left)}
                  </button>
                )}
                <button type="button" className="text-link" onClick={() => setAmount(account.balance)}>
                  Full balance
                </button>
              </div>
            )}
          </div>
          <Field label="Date *">
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Paid by">
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              {METHODS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          <Field label="Receipt or reference number">
            <input value={reference} onChange={(e) => setReference(e.target.value)} />
          </Field>
          <div className="full">
            <Field label="Note">
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Down payment" />
            </Field>
          </div>
        </div>
        {amount > 0 && (
          <div className="notice info" role="status">
            <span>
              {left > 0 ? `Partial payment. ${peso(left)} will still be owed.` : left === 0 ? 'This settles the full balance.' : `${peso(-left)} more than the balance. The extra is kept for the next bill.`}
            </span>
          </div>
        )}
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
