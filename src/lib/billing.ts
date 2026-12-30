import { addDays, addMonthsToDate, daysBetween, today } from './dates';
import { currentProgramNo } from './programs';
import type { Bill, BillLine, Charge, ChargeCategory, Payment, Resident } from '../types';

export interface Preset {
  id: string;
  category: ChargeCategory;
  item: string;
  price: number;
}
export interface Rates {
  treatmentFee: number;
  discount: number;
  medicalFee: number;
  presets: Preset[];
}

export const CATEGORIES: { key: ChargeCategory; label: string }[] = [
  { key: 'checkup', label: 'Check up' },
  { key: 'clinic', label: 'Clinic' },
  { key: 'laundry', label: 'Laundry' },
  { key: 'services', label: 'Services' },
  { key: 'assertion', label: 'Assertion' },
];
export const METHODS = ['Cash', 'GCash', 'Bank transfer', 'Check', 'Other'];

// Starting rates. Every number can be changed on the Billing page.
export const DEFAULT_RATES: Rates = {
  treatmentFee: 45000,
  discount: 10000,
  medicalFee: 25000,
  presets: [
    { id: 'internist', category: 'checkup', item: 'Internal medicine consultation', price: 700 },
    { id: 'psychiatrist', category: 'checkup', item: 'Psychiatrist consultation', price: 2500 },
    { id: 'medicine', category: 'clinic', item: 'Medicine', price: 0 },
    { id: 'laundry', category: 'laundry', item: 'Laundry (per kilo)', price: 55 },
    { id: 'haircut', category: 'services', item: 'Haircut', price: 0 },
    { id: 'toiletries', category: 'assertion', item: 'Toiletries', price: 0 },
  ],
};

/** Money is rounded to centavos after every step so totals never drift. */
export const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const peso = (n: number) => `₱${money(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const lineTotal = (l: BillLine) => money(l.amount - l.discount);
export const chargeTotal = (c: Pick<Charge, 'qty' | 'unitPrice'>) => money(c.qty * c.unitPrice);
export const billTotal = (b: Pick<Bill, 'treatment' | 'medical' | 'pickup' | 'charges'>) =>
  money(lineTotal(b.treatment) + lineTotal(b.medical) + lineTotal(b.pickup) + b.charges.reduce((n, c) => n + chargeTotal(c), 0));

export type BillStatus = 'paid' | 'partial' | 'unpaid' | 'late';
export interface BillView {
  bill: Bill;
  total: number;
  paid: number;
  left: number;
  status: BillStatus;
}
export interface Account {
  bills: BillView[];
  billed: number;
  paid: number;
  /** What is still owed. Never negative; an overpayment is in `credit`. */
  balance: number;
  credit: number;
  late: number;
  /** Earliest unpaid bill. */
  next?: BillView;
}

/** Payments always settle the oldest bill first, so partial payments need no extra bookkeeping. */
export function account(bills: Bill[], payments: Payment[], now = today()): Account {
  const good = payments.filter((p) => !p.voided);
  const paid = money(good.reduce((n, p) => n + p.amount, 0));
  let pool = paid;
  const views = [...bills]
    .sort((a, b) => a.periodStart.localeCompare(b.periodStart) || a.monthNo - b.monthNo)
    .map((bill): BillView => {
      const total = billTotal(bill);
      const use = money(Math.min(pool, Math.max(total, 0)));
      pool = money(pool - use);
      const left = money(total - use);
      const status: BillStatus = left <= 0 ? 'paid' : bill.dueDate < now ? 'late' : use > 0 ? 'partial' : 'unpaid';
      return { bill, total, paid: use, left: Math.max(left, 0), status };
    });
  const billed = money(views.reduce((n, v) => n + v.total, 0));
  return {
    bills: views,
    billed,
    paid,
    balance: money(Math.max(billed - paid, 0)),
    credit: money(Math.max(paid - billed, 0)),
    late: money(views.filter((v) => v.status === 'late').reduce((n, v) => n + v.left, 0)),
    next: views.find((v) => v.left > 0),
  };
}

export const STATUS_INFO: Record<BillStatus, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  paid: { label: 'Paid', tone: 'success' },
  partial: { label: 'Partly paid', tone: 'warning' },
  unpaid: { label: 'Not paid yet', tone: 'neutral' },
  late: { label: 'Delayed', tone: 'danger' },
};

/** One word for the whole account: is this family up to date? */
export function accountStatus(a: Account): { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' } {
  if (a.credit > 0) return { label: a.bills.length ? 'Paid ahead' : 'Paid ahead, no bill yet', tone: 'success' };
  if (!a.bills.length) return { label: 'No bill yet', tone: 'neutral' };
  if (a.late > 0) return { label: 'Delayed', tone: 'danger' };
  if (a.balance > 0) return { label: 'Has a balance', tone: 'warning' };
  return { label: 'Updated', tone: 'success' };
}

/** The next month to bill for the resident's current program. The medical fee is charged once, in month 1. */
export function nextBill(r: Resident, bills: Bill[], rates: Rates, preparedBy: string): Bill {
  const no = currentProgramNo(r);
  const monthNo = Math.max(0, ...bills.filter((b) => b.programNo === no).map((b) => b.monthNo)) + 1;
  const periodStart = addMonthsToDate(r.admissionDate, monthNo - 1);
  const end = addMonthsToDate(r.admissionDate, monthNo);
  const none: BillLine = { amount: 0, discount: 0, remarks: '' };
  return {
    id: `${r.id}_${no}_${monthNo}`,
    residentId: r.id,
    residentName: r.fullName,
    programNo: no,
    monthNo,
    periodStart,
    periodEnd: addDays(end, -1),
    // Each month is due by the start of the next one.
    dueDate: end,
    treatment: { amount: rates.treatmentFee, discount: rates.discount, remarks: '' },
    medical: monthNo === 1 ? { amount: rates.medicalFee, discount: 0, remarks: 'One time, upon admission' } : none,
    pickup: none,
    charges: [],
    preparedBy,
    approvedBy: null,
    approvedAt: null,
    createdAt: new Date().toISOString(),
  };
}

/** Text such as "5 days late" or "Due in 3 days" for an unpaid bill. */
export function dueText(dueDate: string, now = today()): string {
  const n = daysBetween(now, dueDate);
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} late`;
  return n === 0 ? 'Due today' : `Due in ${n} day${n === 1 ? '' : 's'}`;
}

/** Reads an amount typed by a person: "35,000.50" becomes 35000.5. Null when it is not a valid amount. */
export function readAmount(text: string): number | null {
  const t = text.replace(/[₱,\s]/g, '');
  if (t === '') return 0;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : null;
}
