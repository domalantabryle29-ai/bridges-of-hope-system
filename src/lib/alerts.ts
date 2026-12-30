import { TRACK_LABELS, type AlertItem, type Bill, type CalendarEvent, type Payment, type Resident, type StaffUser, type StockItem } from '../types';
import { account, dueText, peso } from './billing';
import { clock, daysBetween, today } from './dates';
import { placeText } from './dorms';
import { isLow } from './stock';

/** How many days before a due date it starts to show. The center asked for 5; editable on the Alerts page. */
export const DEFAULT_REMINDERS = { leadDays: 5 };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const inDays = (n: number) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`);

export interface AlertSources {
  residents: Resident[];
  events?: CalendarEvent[];
  bills?: Bill[];
  payments?: Payment[];
  stock?: StockItem[];
  leadDays: number;
}

// Alerts are calculated from the data every time a page loads.
// Admin sees everything, a caseholder sees their own residents, others see red flags and calendar items.
// (Sending an SMS or e-mail needs server code such as Cloud Functions.)
export function buildAlerts({ residents, events = [], bills = [], payments = [], stock = [], leadDays }: AlertSources, user: StaffUser): AlertItem[] {
  const now = today();
  const out: AlertItem[] = [];

  for (const r of residents) {
    if (r.status !== 'active') continue;
    const detail = [TRACK_LABELS[r.track].split(' (')[0], placeText(r)].filter(Boolean).join(' · ');
    const base = { residentName: r.fullName, detail };

    if (r.redFlag) {
      out.push({
        ...base,
        key: `${r.id}-flag`,
        to: `/residents/${r.id}`,
        kind: 'redFlag',
        severity: 'high',
        title: r.redFlagNote || 'Marked as needing attention',
        when: 'Needs attention',
      });
    }

    const sees = user.role === 'admin' || (user.role === 'caseholder' && r.caseholderId === user.uid);
    if (!sees) continue;
    for (const m of r.milestones ?? []) {
      if (m.done) continue;
      const diff = daysBetween(now, m.dueDate);
      if (diff > leadDays) continue;
      out.push({
        ...base,
        key: `${r.id}-${m.id}`,
        to: `/residents/${r.id}?tab=program`,
        kind: diff < 0 ? 'overdue' : 'dueSoon',
        severity: diff < 0 ? 'high' : 'medium',
        title: m.title,
        when: diff < 0 ? `${plural(-diff, 'day')} overdue` : diff === 0 ? 'Due today' : diff === 1 ? 'Due tomorrow' : `Due in ${diff} days`,
        date: m.dueDate,
      });
    }
  }

  if (user.role === 'admin') {
    for (const r of residents) {
      const mine = bills.filter((b) => b.residentId === r.id);
      if (!mine.length) continue;
      for (const v of account(mine, payments.filter((p) => p.residentId === r.id)).bills) {
        const diff = daysBetween(now, v.bill.dueDate);
        if (v.left <= 0 || diff > leadDays) continue;
        out.push({
          key: `bill-${v.bill.id}`,
          to: `/residents/${r.id}?tab=admin&view=billing`,
          residentName: r.fullName,
          detail: `Month ${v.bill.monthNo} bill`,
          kind: 'billing',
          severity: diff < 0 ? 'high' : 'medium',
          title: `${peso(v.left)} not paid yet`,
          when: dueText(v.bill.dueDate),
          date: v.bill.dueDate,
        });
      }
    }
  }

  for (const i of stock.filter(isLow)) {
    out.push({
      key: `stock-${i.id}`,
      to: '/inventory',
      residentName: i.name,
      detail: 'Facility stock',
      kind: 'stock',
      severity: i.qty === 0 ? 'high' : 'medium',
      title: i.qty === 0 ? 'Out of stock' : `${i.qty} ${i.unit} left`,
      when: `Warn at ${i.min}`,
    });
  }

  for (const e of events) {
    const diff = daysBetween(now, e.date);
    if (diff < 0 || diff > leadDays) continue;
    // Meetings given to one person remind that person (and the admin). The rest remind everyone.
    if (e.assignedTo && e.assignedTo !== user.uid && user.role !== 'admin') continue;
    out.push({
      key: `event-${e.id}`,
      to: `/calendar?date=${e.date}`,
      residentName: e.title,
      detail: [e.type, e.residentName].filter(Boolean).join(' · '),
      kind: 'event',
      severity: 'medium',
      title: [e.type, e.residentName, e.place].filter(Boolean).join(' · '),
      when: [inDays(diff), clock(e.start)].filter(Boolean).join(', '),
      date: e.date,
    });
  }

  const rank = { high: 0, medium: 1 } as const;
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || (a.date ?? '9999').localeCompare(b.date ?? '9999'));
}
