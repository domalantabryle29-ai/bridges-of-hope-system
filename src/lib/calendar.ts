import type { Bill, CalendarEvent, Payment, Resident, StaffUser } from '../types';
import { account, peso } from './billing';

export const EVENT_TYPES = ['Meeting', 'Family dialogue', 'Seminar', 'Visitation', 'Day pass', "Doctor's consultation", 'Activity', 'Other'];

export interface CalItem {
  key: string;
  kind: 'event' | 'step' | 'bill';
  date: string;
  time: string;
  title: string;
  detail: string;
  done?: boolean;
  to?: string;
  event?: CalendarEvent;
}

/** Everything with a date: events, program steps that are due, and (for the admin) unpaid bills. */
export function calendarItems(user: StaffUser, events: CalendarEvent[], residents: Resident[], bills: Bill[], payments: Payment[]): CalItem[] {
  const out: CalItem[] = events.map((e) => ({
    key: e.id,
    kind: 'event',
    date: e.date,
    time: e.start,
    title: e.title,
    detail: [e.type, e.residentName, e.place, e.assignedName && `with ${e.assignedName}`].filter(Boolean).join(' · '),
    event: e,
  }));
  for (const r of residents) {
    if (r.status !== 'active' || !(user.role === 'admin' || (user.role === 'caseholder' && r.caseholderId === user.uid))) continue;
    for (const m of r.milestones ?? []) {
      out.push({ key: `${r.id}-${m.id}`, kind: 'step', date: m.dueDate, time: '', title: r.fullName, detail: m.title, done: m.done, to: `/residents/${r.id}?tab=program` });
    }
  }
  const owners = new Map<string, Bill[]>();
  bills.forEach((b) => owners.set(b.residentId, [...(owners.get(b.residentId) ?? []), b]));
  owners.forEach((list, id) => {
    for (const v of account(list, payments.filter((p) => p.residentId === id)).bills) {
      if (v.left <= 0) continue;
      out.push({ key: `b-${v.bill.id}`, kind: 'bill', date: v.bill.dueDate, time: '', title: v.bill.residentName, detail: `Bill due: ${peso(v.left)}`, to: `/billing/${v.bill.id}` });
    }
  });
  const order = { event: 0, bill: 1, step: 2 };
  return out.sort((a, b) => a.date.localeCompare(b.date) || order[a.kind] - order[b.kind] || a.time.localeCompare(b.time));
}
