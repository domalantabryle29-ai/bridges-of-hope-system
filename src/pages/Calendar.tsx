import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, Check, Pencil, Plus, Printer } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import MonthNav from '../components/MonthNav';
import EventForm from '../components/calendar/EventForm';
import { EmptyState, PageHeader } from '../components/ui';
import { calendarItems, type CalItem } from '../lib/calendar';
import { clock, dayInMonth, daysInMonth, monthOf, parseDate, today } from '../lib/dates';
import { canAddEvents, canBill } from '../lib/permissions';
import { useCollection } from '../lib/useCollection';
import type { Bill, CalendarEvent, Payment, Resident, StaffUser } from '../types';

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function Calendar() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const now = today();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : now;
  const month = monthOf(day);
  const bill = !!profile && canBill(profile.role);
  const { data: events, error } = useCollection<CalendarEvent>('events');
  const { data: residents } = useCollection<Resident>('residents');
  const { data: staff } = useCollection<StaffUser>('users', 'name');
  const { data: bills } = useCollection<Bill>('bills', undefined, 'asc', undefined, bill);
  const { data: payments } = useCollection<Payment>('payments', undefined, 'asc', undefined, bill);
  const [form, setForm] = useState<CalendarEvent | 'new' | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, CalItem[]>();
    if (profile) calendarItems(profile, events, residents, bills, payments).forEach((i) => map.set(i.date, [...(map.get(i.date) ?? []), i]));
    return map;
  }, [profile, events, residents, bills, payments]);

  if (!profile) return null;
  const setDay = (d: string) => setParams({ date: d }, { replace: true });
  const lead = parseDate(`${month}-01`).getDay();
  const cells = Array.from({ length: daysInMonth(month) }, (_, i) => dayInMonth(month, i + 1));
  const items = byDay.get(day) ?? [];
  const mayAdd = canAddEvents(profile.role);

  return (
    <>
      <PageHeader
        title="Calendar"
        subtitle={bill ? 'Meetings, program steps that are due, and unpaid bills.' : 'Meetings and program steps that are due.'}
        actions={
          <>
            <Link className="btn" to={`/print/calendar?month=${month}`} target="_blank" rel="noopener">
              <Printer size={16} aria-hidden /> Print
            </Link>
            {mayAdd && (
              <button className="btn primary" onClick={() => setForm('new')}>
                <Plus size={16} aria-hidden /> Add event
              </button>
            )}
          </>
        }
      />
      {error && <div className="error">{error}</div>}
      <div className="cal-layout">
        <section className="card">
          <div className="sheet-bar">
            <MonthNav month={month} allowFuture onChange={(m) => setDay(m === monthOf(now) ? now : `${m}-01`)} />
            <span className="cal-legend muted small-text">
              <i className="dot k-event" /> Event <i className="dot k-step" /> Program step {bill && (<><i className="dot k-bill" /> Bill</>)}
            </span>
          </div>
          <div className="cal">
            {WEEK.map((w) => (
              <span key={w} className="cal-week">
                {w}
              </span>
            ))}
            {Array.from({ length: lead }, (_, i) => (
              <span key={`x${i}`} />
            ))}
            {cells.map((d) => {
              const list = byDay.get(d) ?? [];
              return (
                <button
                  key={d}
                  className={`cal-day${d === now ? ' today' : ''}${d === day ? ' on' : ''}`}
                  aria-pressed={d === day}
                  aria-label={`${parseDate(d).toLocaleDateString('en-PH', { month: 'long', day: 'numeric' })}, ${list.length} item${list.length === 1 ? '' : 's'}`}
                  onClick={() => setDay(d)}
                >
                  <b>{Number(d.slice(8))}</b>
                  {list.slice(0, 3).map((i) => (
                    <span key={i.key} className={`cal-item k-${i.kind}${i.done ? ' done' : ''}`}>
                      <span>
                        {i.time && `${clock(i.time).replace(':00', '')} `}
                        {i.title}
                      </span>
                    </span>
                  ))}
                  {list.length > 3 && <span className="cal-more">+{list.length - 3} more</span>}
                </button>
              );
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2 className="card-title">{parseDate(day).toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}</h2>
          </div>
          {items.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="Nothing scheduled"
              actions={
                mayAdd ? (
                  <button className="btn small" onClick={() => setForm('new')}>
                    <Plus size={14} aria-hidden /> Add event
                  </button>
                ) : undefined
              }
            />
          ) : (
            <ul className="plain-rows">
              {items.map((i) => (
                <li key={i.key}>
                  <i className={`dot k-${i.kind}`} aria-hidden />
                  <span className="grow">
                    {i.to ? (
                      <Link to={i.to} className="strong">
                        {i.title}
                      </Link>
                    ) : (
                      <strong>{i.title}</strong>
                    )}
                    <span className="muted small-text">
                      {i.event?.start && `${clock(i.event.start)}${i.event.end ? ` to ${clock(i.event.end)}` : ''} · `}
                      {i.detail}
                    </span>
                    {i.event?.notes && <span className="small-text">{i.event.notes}</span>}
                  </span>
                  {i.done && (
                    <span className="tag success">
                      <Check size={12} aria-hidden /> Done
                    </span>
                  )}
                  {i.event && (profile.role === 'admin' || i.event.createdByUid === profile.uid) && (
                    <button className="icon-btn" aria-label={`Edit ${i.title}`} onClick={() => setForm(i.event!)}>
                      <Pencil size={15} aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {form && <EventForm event={form === 'new' ? undefined : form} date={day} residents={residents} staff={staff} onClose={() => setForm(null)} />}
    </>
  );
}
