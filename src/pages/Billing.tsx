import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReceiptText, Search, SlidersHorizontal, Wallet } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import PaymentModal from '../components/billing/PaymentModal';
import RatesModal from '../components/billing/RatesModal';
import { Badge, EmptyState, PageHeader, Spinner } from '../components/ui';
import { DEFAULT_RATES, account, accountStatus, dueText, money, peso } from '../lib/billing';
import { formatDate, monthOf, today } from '../lib/dates';
import { useSetting } from '../lib/settings';
import { useCollection } from '../lib/useCollection';
import type { Bill, Payment, Resident } from '../types';

type Show = 'owing' | 'late' | 'all';

/** Every resident's balance in one list. */
export default function Billing() {
  const { profile } = useAuth();
  const { data: residents, loading } = useCollection<Resident>('residents');
  const { data: bills, loading: b2, error } = useCollection<Bill>('bills');
  const { data: payments, loading: p2 } = useCollection<Payment>('payments');
  const { value: rates } = useSetting('billing', DEFAULT_RATES);
  const [q, setQ] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [payFor, setPayFor] = useState<string | null>(null);
  const [ratesOpen, setRatesOpen] = useState(false);

  const rows = useMemo(
    () =>
      residents
        .map((r) => ({ r, a: account(bills.filter((b) => b.residentId === r.id), payments.filter((p) => p.residentId === r.id)) }))
        // Someone who left and owes nothing does not need to stay on the list.
        .filter(({ r, a }) => r.status === 'active' || a.balance > 0)
        .sort((x, y) => y.a.late - x.a.late || y.a.balance - x.a.balance || x.r.fullName.localeCompare(y.r.fullName)),
    [residents, bills, payments],
  );
  if (!profile) return null;
  if (loading || b2 || p2) return <Spinner />;

  const owed = money(rows.reduce((n, x) => n + x.a.balance, 0));
  const late = money(rows.reduce((n, x) => n + x.a.late, 0));
  const got = money(payments.filter((p) => !p.voided && monthOf(p.date) === monthOf(today())).reduce((n, p) => n + p.amount, 0));
  const shown = rows.filter(
    ({ r, a }) => r.fullName.toLowerCase().includes(q.trim().toLowerCase()) && (show === 'all' || (show === 'late' ? a.late > 0 : a.balance > 0)),
  );
  const target = rows.find((x) => x.r.id === payFor);

  return (
    <>
      <PageHeader
        title="Billing"
        subtitle="Balances of every resident. Only administrators can open this page."
        actions={
          <button className="btn" onClick={() => setRatesOpen(true)}>
            <SlidersHorizontal size={16} aria-hidden /> Rates
          </button>
        }
      />

      <div className="card money-strip">
        <div>
          <small>Still to collect</small>
          <strong>{peso(owed)}</strong>
        </div>
        <div>
          <small>Delayed</small>
          <strong className={late > 0 ? 'late' : undefined}>{peso(late)}</strong>
        </div>
        <div>
          <small>Received this month</small>
          <strong>{peso(got)}</strong>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-wrap">
          <Search size={16} aria-hidden />
          <input className="search" placeholder="Search a resident…" aria-label="Search a resident" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
          <option value="all">Everyone</option>
          <option value="owing">With a balance</option>
          <option value="late">Delayed only</option>
        </select>
      </div>

      {error && <div className="error">{error}</div>}
      {shown.length === 0 ? (
        <section className="card">
          <EmptyState icon={ReceiptText} title="No one to show" text="Try another search or filter." />
        </section>
      ) : (
        <div className="card table-wrap">
          <table className="stack-table">
            <thead>
              <tr>
                <th>Resident</th>
                <th className="num">Balance</th>
                <th>Status</th>
                <th>Next due</th>
                <th className="num">Paid so far</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ r, a }) => {
                const s = accountStatus(a);
                return (
                  <tr key={r.id}>
                    <td>
                      <Link to={`/residents/${r.id}?tab=admin&view=billing`} className="strong">
                        {r.fullName}
                      </Link>
                      {r.status !== 'active' && <span className="muted small-text"> · discharged</span>}
                    </td>
                    <td className="num strong">{peso(a.balance)}</td>
                    <td>
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </td>
                    <td>
                      {a.next ? (
                        <>
                          {formatDate(a.next.bill.dueDate)} <span className="muted small-text">{dueText(a.next.bill.dueDate)}</span>
                        </>
                      ) : (
                        a.credit > 0 ? `${peso(a.credit)} kept for the next bill` : '-'
                      )}
                    </td>
                    <td className="num">{peso(a.paid)}</td>
                    <td>
                      <button className="btn small" onClick={() => setPayFor(r.id)}>
                        <Wallet size={14} aria-hidden /> Payment
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {target && <PaymentModal resident={target.r} account={target.a} onClose={() => setPayFor(null)} />}
      {ratesOpen && <RatesModal rates={rates} onClose={() => setRatesOpen(false)} />}
    </>
  );
}
