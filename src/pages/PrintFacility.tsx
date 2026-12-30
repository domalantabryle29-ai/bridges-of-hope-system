import { useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import PrintShell, { PrintRow } from '../components/print/PrintShell';
import { Empty, Spinner } from '../components/ui';
import { CATEGORIES, account, billTotal, chargeTotal, lineTotal, money, peso } from '../lib/billing';
import { calendarItems } from '../lib/calendar';
import { clock, dayInMonth, daysInMonth, formatDate, monthLabel, monthOf, parseDate, today } from '../lib/dates';
import { bedName, dormOf, useDorms } from '../lib/dorms';
import { canBill, canViewStock } from '../lib/permissions';
import { ordinal } from '../lib/programs';
import { STOCK_CATEGORIES } from '../lib/stock';
import { useCollection } from '../lib/useCollection';
import { useResident } from '../lib/useResident';
import type { Bill, CalendarEvent, Payment, Resident, StockItem } from '../types';

/** Who sleeps where, dorm by dorm. */
export function PrintDorms() {
  const { profile } = useAuth();
  const { data: residents, loading } = useCollection<Resident>('residents');
  const { dorms, loading: l2 } = useDorms();
  if (!profile) return null;
  if (loading || l2) return <Spinner />;
  const active = residents.filter((r) => r.status === 'active');
  const noBed = active.filter((r) => !dormOf(r, dorms)?.beds.some((b) => b.id === r.bedId));
  return (
    <PrintShell title={`Dorm list, ${formatDate(today())}`}>
      <div className="pr-dorms">
        {dorms
          .filter((d) => d.open || active.some((r) => dormOf(r, dorms)?.id === d.id))
          .map((d) => {
            const people = active.filter((r) => dormOf(r, dorms)?.id === d.id);
            return (
              <table key={d.id} className="pr-table">
                <thead>
                  <tr>
                    <th colSpan={2}>
                      {d.name}
                      {d.sex === 'Any' ? '' : ` (${d.sex.toLowerCase()})`}, {people.length} of {d.beds.length}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {d.beds.map((b) => (
                    <tr key={b.id}>
                      <td>{bedName(b)}</td>
                      <td>
                        <b>{people.find((r) => r.bedId === b.id)?.fullName ?? ''}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          })}
      </div>
      {noBed.length > 0 && <PrintRow label="Without a bed" value={noBed.map((r) => r.fullName).join(', ')} />}
      <PrintRow label="Prepared by" value={profile.name} />
    </PrintShell>
  );
}

export function PrintStock() {
  const { profile } = useAuth();
  const allowed = !!profile && canViewStock(profile.role);
  const { data, loading } = useCollection<StockItem>('stockItems', 'name', 'asc', undefined, allowed);
  if (!profile) return null;
  if (!allowed) return <Empty text="You do not have access to this printout." />;
  if (loading) return <Spinner />;
  const show = (m?: { qty: number; date: string } | null) => (m ? `${m.qty} (${formatDate(m.date)})` : '');
  return (
    <PrintShell title={`Facility stock, ${formatDate(today())}`}>
      <table className="pr-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>In stock</th>
            <th>Last in</th>
            <th>Last out</th>
            <th>Actual count</th>
          </tr>
        </thead>
        <tbody>
          {STOCK_CATEGORIES.map((c) => {
            const list = data.filter((i) => i.category === c.key && !i.hidden);
            return list.length
              ? [
                  <tr key={c.key} className="group">
                    <td colSpan={5}>{c.label}</td>
                  </tr>,
                  ...list.map((i) => (
                    <tr key={i.id}>
                      <td>{i.name}</td>
                      <td>
                        <b>{i.qty}</b> {i.unit}
                      </td>
                      <td>{show(i.lastIn)}</td>
                      <td>{show(i.lastOut)}</td>
                      <td />
                    </tr>
                  )),
                ]
              : null;
          })}
        </tbody>
      </table>
      <PrintRow label="Prepared by" value={profile.name} />
    </PrintShell>
  );
}

export function PrintCalendar() {
  const { profile } = useAuth();
  const [params] = useSearchParams();
  const { data: events, loading } = useCollection<CalendarEvent>('events');
  const asked = params.get('month') ?? '';
  const month = /^\d{4}-\d{2}$/.test(asked) ? asked : monthOf(today());
  if (!profile) return null;
  if (loading) return <Spinner />;
  // Only events: the printed calendar may hang on a wall, so no balances and no treatment steps.
  const items = calendarItems(profile, events, [], [], []);
  const lead = parseDate(`${month}-01`).getDay();
  const cells = [...Array.from({ length: lead }, () => ''), ...Array.from({ length: daysInMonth(month) }, (_, i) => dayInMonth(month, i + 1))];
  while (cells.length % 7) cells.push('');
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return (
    <PrintShell title={`Schedule for ${monthLabel(month)}`} landscape>
      <table className="pr-cal">
        <thead>
          <tr>
            {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
              <th key={d}>{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, i) => (
            <tr key={i}>
              {w.map((d, j) => (
                <td key={j}>
                  {d && <b>{Number(d.slice(8))}</b>}
                  {items
                    .filter((x) => d && x.date === d)
                    .map((x) => (
                      <p key={x.key}>
                        {x.time && `${clock(x.time)} `}
                        {x.title}
                      </p>
                    ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </PrintShell>
  );
}

/** The paper billing record, with payments and what is still owed added below. */
export function PrintBill() {
  const { billId } = useParams();
  const { profile } = useAuth();
  const allowed = !!profile && canBill(profile.role);
  const { data: bills, loading } = useCollection<Bill>('bills', undefined, 'asc', undefined, allowed);
  const { data: payments, loading: l2 } = useCollection<Payment>('payments', undefined, 'asc', undefined, allowed);
  const bill = bills.find((b) => b.id === billId);
  const resident = useResident(bill?.residentId);
  if (!profile) return null;
  if (!allowed) return <Empty text="You do not have access to this printout." />;
  if (loading || l2) return <Spinner />;
  if (!bill) return <Empty text="Bill not found." />;
  if (resident === undefined) return <Spinner />;

  const acc = account(
    bills.filter((b) => b.residentId === bill.residentId),
    payments.filter((p) => p.residentId === bill.residentId),
  );
  const at = acc.bills.findIndex((v) => v.bill.id === bill.id);
  const mine = acc.bills[at]!;
  const before = money(acc.bills.slice(0, at).reduce((n, v) => n + v.left, 0));
  const contact = resident?.contactPersons?.find((c) => c.primary) ?? resident?.contactPersons?.[0];
  const lines = [
    ['Treatment fee', bill.treatment],
    ['Medical fee', bill.medical],
    ['Pick up', bill.pickup],
  ] as const;

  return (
    <PrintShell title="Billing record">
      <div className="pr-grid2">
        <PrintRow label="Name" value={bill.residentName} />
        <PrintRow label="Date of birth" value={formatDate(resident?.birthDate)} />
        <PrintRow label="Person to contact in case of emergency" value={contact?.name ?? resident?.admin?.guardian} />
        <PrintRow label="Contact #" value={contact?.phone ?? resident?.admin?.contact} />
        <PrintRow label="Admission date" value={formatDate(resident?.admissionDate)} />
        <PrintRow label="Billing period" value={`${formatDate(bill.periodStart)} to ${formatDate(bill.periodEnd)}${bill.programNo > 1 ? `, ${ordinal(bill.programNo)} program` : ''}`} />
      </div>

      <table className="pr-table money">
        <thead>
          <tr>
            <th>Items</th>
            <th>Remarks</th>
            <th className="num">Amount</th>
            <th className="num">Discount</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {lines.map(([label, l]) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{l.remarks}</td>
              <td className="num">{l.amount ? peso(l.amount) : '-'}</td>
              <td className="num">{l.discount ? peso(l.discount) : '-'}</td>
              <td className="num">{lineTotal(l) ? peso(lineTotal(l)) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Other charges</h3>
      <table className="pr-table money">
        <thead>
          <tr>
            <th>Date</th>
            <th>Particulars / items</th>
            <th className="num">Quantity</th>
            <th className="num">Unit price</th>
            <th className="num">Amount</th>
          </tr>
        </thead>
        <tbody>
          {CATEGORIES.map((c) => {
            const list = bill.charges.filter((x) => x.category === c.key);
            return [
              <tr key={c.key} className="group">
                <td colSpan={5}>{c.label}</td>
              </tr>,
              ...(list.length
                ? list.map((x) => (
                    <tr key={x.id}>
                      <td>{formatDate(x.date)}</td>
                      <td>{x.item}</td>
                      <td className="num">{x.qty}</td>
                      <td className="num">{peso(x.unitPrice)}</td>
                      <td className="num">{peso(chargeTotal(x))}</td>
                    </tr>
                  ))
                : [
                    <tr key={`${c.key}-none`}>
                      <td colSpan={4} />
                      <td className="num">-</td>
                    </tr>,
                  ]),
            ];
          })}
        </tbody>
      </table>

      <table className="pr-totals">
        <tbody>
          <tr>
            <td>Total for this month</td>
            <td>{peso(billTotal(bill))}</td>
          </tr>
          <tr>
            <td>Paid for this month</td>
            <td>{peso(mine.paid)}</td>
          </tr>
          {before > 0 && (
            <tr>
              <td>Unpaid from earlier months</td>
              <td>{peso(before)}</td>
            </tr>
          )}
          <tr className="grand">
            <td>Amount to pay</td>
            <td>{peso(mine.left + before)}</td>
          </tr>
        </tbody>
      </table>

      <div className="pr-signs">
        <div>
          <span className="pr-line">{bill.preparedBy}</span>
          Prepared by
        </div>
        <div>
          <span className="pr-line">{bill.approvedBy ?? ''}</span>
          Approved by
        </div>
        <div className="pr-dates">
          <PrintRow label="Due date" value={formatDate(bill.dueDate)} />
          <PrintRow label="Print date" value={formatDate(today())} />
        </div>
      </div>
      <p className="pr-warn">*Please be reminded that late payments will be charged with the appropriate penalty pursuant to the Admin contract</p>
    </PrintShell>
  );
}
