import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Copy, Pencil, Pill, Plus, Printer } from 'lucide-react';
import { deleteField, doc, writeBatch, type DocumentData, type UpdateData } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import MonthNav from '../MonthNav';
import { EmptyState, Field, Modal, Spinner } from '../ui';
import { logActivity } from '../../lib/activity';
import { addDays, addMonths, dayInMonth, daysInMonth, formatDate, monthLabel, monthOf, today } from '../../lib/dates';
import { MARKS, markShort, sortedRows } from '../../lib/meds';
import { useScrollToToday } from '../../lib/useScrollToToday';
import { useResidentCollection } from '../../lib/useResidentCollection';
import type { MedMark, MedMonth, MedRow, Resident } from '../../types';

interface Props {
  resident: Resident;
  programNo: number;
  canEdit: boolean;
}

/** The paper medication sheet: one row per medicine and time, one box per day. */
export default function MedicationSheet({ resident, programNo, canEdit }: Props) {
  const { profile } = useAuth();
  const now = today();
  const [month, setMonthRaw] = useState(monthOf(now));
  const [day, setDay] = useState(now);
  const [editing, setEditing] = useState<MedRow | 'new' | null>(null);
  const [error, setError] = useState('');
  const { data, loading, error: loadError } = useResidentCollection<MedMonth>(resident.id, 'medSheets');

  const idOf = (m: string) => `${programNo}_${m}`;
  const rows = sortedRows(data.find((m) => m.id === idOf(month))?.rows);
  const lastRows = sortedRows(data.find((m) => m.id === idOf(addMonths(month, -1)))?.rows).filter((r) => !r.stopped);
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => i + 1);
  const dayNo = Number(day.slice(8));
  const due = rows.filter((r) => !r.stopped || day <= r.stopped);
  const waiting = due.filter((r) => !r.marks?.[dayNo]).length;

  const sheetRef = useScrollToToday(!loading && rows.length > 0, month);
  const setMonth = (m: string) => {
    setMonthRaw(m);
    setDay(m === monthOf(now) ? now : m < monthOf(now) ? dayInMonth(m, daysInMonth(m)) : dayInMonth(m, 1));
  };
  const moveDay = (n: number) => {
    const d = addDays(day, n);
    if (d > now) return;
    setMonthRaw(monthOf(d));
    setDay(d);
  };

  /** Creates the month's sheet when needed, then applies `patch` to it, as one save. */
  async function write(patch: UpdateData<DocumentData>) {
    const ref = doc(db, 'residents', resident.id, 'medSheets', idOf(month));
    const batch = writeBatch(db);
    batch.set(ref, { id: idOf(month), programNo, month }, { merge: true });
    batch.update(ref, patch);
    await batch.commit();
  }

  async function mark(r: MedRow, v: MedMark) {
    if (!profile) return;
    setError('');
    const clear = r.marks?.[dayNo]?.v === v;
    try {
      await write({
        [`rows.${r.id}.marks.${dayNo}`]: clear ? deleteField() : { v, by: profile.name, at: new Date().toISOString() },
      });
      const word = MARKS.find((m) => m.v === v)!.label.toLowerCase();
      await logActivity(
        profile,
        clear ? 'Cleared a medication mark' : `Medication ${word}`,
        `${resident.fullName}: ${r.medicine} ${r.time} (${formatDate(day)})`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  async function copyLast() {
    if (!profile) return;
    setError('');
    try {
      const patch: UpdateData<DocumentData> = {};
      lastRows.forEach((r, i) => {
        const id = `m${Date.now()}${i}`;
        patch[`rows.${id}`] = { id, medicine: r.medicine, dose: r.dose, time: r.time, order: i, marks: {} };
      });
      await write(patch);
      await logActivity(profile, 'Started medication sheet', `${resident.fullName} (${monthLabel(month)})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not copy.');
    }
  }

  return (
    <section className="card">
      <div className="card-head wrap-head">
        <h2 className="card-title">Medication sheet</h2>
        <div className="card-actions tight">
          <Link className="btn small" to={`/print/${resident.id}/medication?program=${programNo}&month=${month}`} target="_blank" rel="noopener">
            <Printer size={14} aria-hidden /> Print
          </Link>
          {canEdit && (
            <button className="btn small primary" onClick={() => setEditing('new')}>
              <Plus size={14} aria-hidden /> Add medicine
            </button>
          )}
        </div>
      </div>

      <div className="sheet-bar">
        <MonthNav month={month} onChange={setMonth} />
      </div>

      {(error || loadError) && <div className="error">{error || loadError}</div>}
      {loading ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Pill}
          title={`No medicines for ${monthLabel(month)}`}
          text={canEdit ? 'Add each medicine with its dose and time. The nurse then marks it every day.' : 'The nurse has not added any medicine for this month.'}
          actions={
            canEdit && lastRows.length > 0 ? (
              <button className="btn small" onClick={() => void copyLast()}>
                <Copy size={14} aria-hidden /> Copy {lastRows.length} medicine{lastRows.length === 1 ? '' : 's'} from last month
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="day-panel">
            <div className="day-head">
              <button className="icon-btn" aria-label="Previous day" onClick={() => moveDay(-1)}>
                <ChevronLeft size={18} aria-hidden />
              </button>
              <strong>{day === now ? `Today, ${formatDate(day)}` : formatDate(day)}</strong>
              <button className="icon-btn" aria-label="Next day" disabled={day >= now} onClick={() => moveDay(1)}>
                <ChevronRight size={18} aria-hidden />
              </button>
              <span className={waiting ? 'tag warning' : 'tag success'}>{waiting ? `${waiting} not marked yet` : 'All marked'}</span>
            </div>
            <ul className="med-list">
              {due.map((r) => {
                const m = r.marks?.[dayNo];
                return (
                  <li key={r.id}>
                    <div className="med-name">
                      <strong>{r.medicine}</strong>
                      <span className="muted small-text">
                        {[r.dose, r.time].filter(Boolean).join(' · ')}
                        {m ? ` · marked by ${m.by}` : ''}
                      </span>
                    </div>
                    {canEdit && day <= now ? (
                      <div className="mark-group" role="group" aria-label={`${r.medicine} ${r.time}`}>
                        {MARKS.map((x) => (
                          <button key={x.v} className={`mark-btn ${m?.v === x.v ? `on m-${x.v}` : ''}`} aria-pressed={m?.v === x.v} onClick={() => void mark(r, x.v)}>
                            {x.label}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="tag">{m ? MARKS.find((x) => x.v === m.v)!.label : 'Not marked'}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div ref={sheetRef} className="sheet med-sheet" tabIndex={0} role="region" aria-label="Medication sheet, scroll sideways for more days">
            <table>
              <thead>
                <tr>
                  <th scope="col">Medicine</th>
                  {days.map((d) => {
                    const iso = dayInMonth(month, d);
                    return (
                      <th key={d} scope="col" className={iso === day ? 'today' : undefined}>
                        <button className="day-btn" disabled={iso > now} onClick={() => setDay(iso)} aria-label={`Show ${formatDate(iso)}`}>
                          {d}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.stopped ? 'stopped' : undefined}>
                    <th scope="row">
                      <span className="med-row-head">
                        <span>
                          {r.medicine}
                          <small>
                            {[r.dose, r.time].filter(Boolean).join(' · ')}
                            {r.stopped ? ` · stopped ${formatDate(r.stopped)}` : ''}
                          </small>
                        </span>
                        {canEdit && (
                          <button className="icon-btn" aria-label={`Edit ${r.medicine} ${r.time}`} onClick={() => setEditing(r)}>
                            <Pencil size={14} aria-hidden />
                          </button>
                        )}
                      </span>
                    </th>
                    {days.map((d) => {
                      const m = r.marks?.[d];
                      return (
                        <td key={d} className={m ? `m-${m.v}` : undefined} title={m ? `${MARKS.find((x) => x.v === m.v)!.label}, by ${m.by}` : undefined}>
                          {markShort(m?.v)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small-text sheet-foot">✓ Given · R Refused · NS No stock · H On hold. Click a day number to open that day.</p>
        </>
      )}

      {editing && (
        <MedForm
          row={editing === 'new' ? undefined : editing}
          order={rows.length}
          onClose={() => setEditing(null)}
          onSave={async (list, action) => {
            const patch: UpdateData<DocumentData> = {};
            for (const r of list) {
              if (editing === 'new') patch[`rows.${r.id}`] = r;
              else {
                // Change only the details, so marks saved by someone else in the meantime are kept.
                patch[`rows.${r.id}.medicine`] = r.medicine;
                patch[`rows.${r.id}.dose`] = r.dose;
                patch[`rows.${r.id}.time`] = r.time;
                patch[`rows.${r.id}.stopped`] = r.stopped ?? null;
              }
            }
            await write(patch);
            if (profile) await logActivity(profile, action, `${resident.fullName}: ${list[0]!.medicine}`);
          }}
          onDelete={async (r) => {
            await write({ [`rows.${r.id}`]: deleteField() });
            if (profile) await logActivity(profile, 'Removed a medicine added by mistake', `${resident.fullName}: ${r.medicine}`);
          }}
        />
      )}
    </section>
  );
}

const TIMES = ['6:00 AM', '8:00 AM', '12:00 NN', '2:00 PM', '6:00 PM', '8:00 PM', 'Bedtime', 'As needed'];

function MedForm({
  row,
  order,
  onClose,
  onSave,
  onDelete,
}: {
  row?: MedRow;
  order: number;
  onClose: () => void;
  onSave: (rows: MedRow[], action: string) => Promise<void>;
  onDelete: (row: MedRow) => Promise<void>;
}) {
  const [medicine, setMedicine] = useState(row?.medicine ?? '');
  const [dose, setDose] = useState(row?.dose ?? '');
  const [times, setTimes] = useState<string[]>(row ? [row.time] : []);
  const [other, setOther] = useState(row && !TIMES.includes(row.time) ? row.time : '');
  const [stopped, setStopped] = useState(row?.stopped ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const hasMarks = Object.keys(row?.marks ?? {}).length > 0;

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!medicine.trim()) return setError('Enter the name of the medicine.');
    const known = times.filter((t) => TIMES.includes(t));
    const chosen = row ? [other.trim() || known[0] || ''] : [...known, ...(other.trim() ? [other.trim()] : [])];
    if (!chosen.length || !chosen[0]) return setError('Choose at least one time.');
    const list: MedRow[] = chosen.map((time, i) => ({
      id: row?.id ?? `m${Date.now()}${i}`,
      medicine: medicine.trim(),
      dose: dose.trim(),
      time,
      order: row?.order ?? order + i,
      stopped: stopped || null,
      marks: row?.marks ?? {},
    }));
    void run(() => onSave(list, row ? (stopped && !row.stopped ? 'Stopped a medicine' : 'Changed a medicine') : 'Added a medicine'));
  }

  return (
    <Modal title={row ? 'Edit medicine' : 'Add medicine'} onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <div className="form-grid">
          <Field label="Name of medicine *">
            <input value={medicine} onChange={(e) => setMedicine(e.target.value)} autoFocus />
          </Field>
          <Field label="Dose">
            <input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="e.g. 500 mg, 1 tablet" />
          </Field>
        </div>
        <fieldset className="plain">
          <legend>{row ? 'Time *' : 'Time * (choose every one that applies)'}</legend>
          <div className="chip-group">
            {TIMES.map((t) => {
              const on = times.includes(t) && !(row && other.trim());
              return (
                <label key={t} className={on ? 'chip-check on' : 'chip-check'}>
                  <input
                    type={row ? 'radio' : 'checkbox'}
                    name="med-time"
                    checked={on}
                    onChange={() => {
                      if (row) {
                        setTimes([t]);
                        setOther('');
                      } else setTimes(on ? times.filter((x) => x !== t) : [...times, t]);
                    }}
                  />
                  <span>{t}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <Field label="Other time">
          <input value={other} onChange={(e) => setOther(e.target.value)} placeholder="e.g. 10:30 AM" />
        </Field>
        {row && (
          <Field label="Stopped on (leave blank if still taken)">
            <input type="date" value={stopped} onChange={(e) => setStopped(e.target.value)} />
          </Field>
        )}
        {error && <div className="error">{error}</div>}
        <div className="form-actions wrap">
          {row && !hasMarks && (
            <button type="button" className="btn" disabled={busy} onClick={() => void run(() => onDelete(row))}>
              Remove
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save medicine'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
