import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Info, Pencil, Plus, Printer, SlidersHorizontal } from 'lucide-react';
import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import MonthNav from '../MonthNav';
import { Field, Modal, Spinner } from '../ui';
import { logActivity } from '../../lib/activity';
import { dayInMonth, daysInMonth, formatDate, monthOf, today } from '../../lib/dates';
import { useSetting } from '../../lib/settings';
import { useScrollToToday } from '../../lib/useScrollToToday';
import { useResidentCollection } from '../../lib/useResidentCollection';
import { DEFAULT_LIMITS, FLAG_WORD, VITAL_ROWS, flagOf, impossible, rowLabel, type VitalField, type VitalLimits } from '../../lib/vitals';
import VitalFlag from './VitalFlag';
import LimitsModal from './LimitsModal';
import type { Resident, VitalDay, VitalMonth } from '../../types';

interface Props {
  resident: Resident;
  programNo: number;
  canEdit: boolean;
}

/** The paper vital signs monitoring sheet: one column per day, abnormal values marked. */
export default function VitalSigns({ resident, programNo, canEdit }: Props) {
  const { profile } = useAuth();
  const [month, setMonth] = useState(monthOf(today()));
  const [entry, setEntry] = useState<string | null>(null);
  const [limitsOpen, setLimitsOpen] = useState(false);
  const { value: limits } = useSetting('vitalLimits', DEFAULT_LIMITS);
  const { data, loading, error } = useResidentCollection<VitalMonth>(resident.id, 'vitals');

  const sheet = data.find((m) => m.id === `${programNo}_${month}`);
  const days = Array.from({ length: daysInMonth(month) }, (_, i) => i + 1);
  const now = today();
  const abnormal = days.reduce(
    (n, d) => n + VITAL_ROWS.filter((r) => ['high', 'low'].includes(flagOf(r.key, sheet?.days?.[d]?.[r.key], limits))).length,
    0,
  );

  // Bring today's column into view when the sheet opens.
  const sheetRef = useScrollToToday(!loading && month === monthOf(now), month);

  return (
    <section className="card">
      <div className="card-head wrap-head">
        <h2 className="card-title">Vital signs</h2>
        <div className="card-actions tight">
          {profile?.role === 'admin' && (
            <button className="btn small" onClick={() => setLimitsOpen(true)}>
              <SlidersHorizontal size={14} aria-hidden /> Normal ranges
            </button>
          )}
          <Link className="btn small" to={`/print/${resident.id}/vitals?program=${programNo}&month=${month}`} target="_blank" rel="noopener">
            <Printer size={14} aria-hidden /> Print
          </Link>
          {canEdit && (
            <button className="btn small primary" onClick={() => setEntry(now)}>
              <Plus size={14} aria-hidden /> Record vital signs
            </button>
          )}
        </div>
      </div>

      {!limits.confirmedBy && (
        <div className="notice info">
          <Info size={16} aria-hidden />
          <span>High and Low use common adult ranges for now. The center&apos;s nurse still needs to confirm them.</span>
        </div>
      )}

      <div className="sheet-bar">
        <MonthNav month={month} onChange={setMonth} />
        <span className={abnormal ? 'tag danger' : 'tag'}>
          {abnormal ? `${abnormal} abnormal value${abnormal === 1 ? '' : 's'} this month` : 'No abnormal values this month'}
        </span>
      </div>

      {error && <div className="error">{error}</div>}
      {loading ? (
        <Spinner />
      ) : (
        <div ref={sheetRef} className="sheet vital-sheet" tabIndex={0} role="region" aria-label="Vital signs sheet, scroll sideways for more days">
          <table>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {days.map((d) => {
                  const iso = dayInMonth(month, d);
                  return (
                    <th key={d} scope="col" className={iso === now ? 'today' : undefined}>
                      {canEdit && iso <= now ? (
                        <button className="day-btn" onClick={() => setEntry(iso)} aria-label={`Open ${formatDate(iso)}`}>
                          {d}
                        </button>
                      ) : (
                        d
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {VITAL_ROWS.map((r) => (
                <tr key={r.key}>
                  <th scope="row">
                    {r.group} {r.slot && <b>{r.slot}</b>}
                    <small>{r.unit}</small>
                  </th>
                  {days.map((d) => {
                    const v = sheet?.days?.[d]?.[r.key];
                    const f = flagOf(r.key, v, limits);
                    return (
                      <td key={d} className={f ? `flag-${f}` : undefined} title={f ? FLAG_WORD[f] : undefined}>
                        {v}
                        <VitalFlag flag={f} short />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small-text sheet-foot">
        AM is morning, PM is afternoon, HS is bedtime. {canEdit && 'Click a day number to add or correct that day.'}
      </p>

      {entry && <VitalEntry resident={resident} programNo={programNo} date={entry} months={data} limits={limits} onClose={() => setEntry(null)} />}
      {limitsOpen && <LimitsModal limits={limits} onClose={() => setLimitsOpen(false)} />}
    </section>
  );
}

function VitalEntry({
  resident,
  programNo,
  date: first,
  months,
  limits,
  onClose,
}: {
  resident: Resident;
  programNo: number;
  date: string;
  months: VitalMonth[];
  limits: VitalLimits;
  onClose: () => void;
}) {
  const { profile } = useAuth();
  const [date, setDate] = useState(first);
  const saved = months.find((m) => m.id === `${programNo}_${monthOf(date)}`)?.days?.[Number(date.slice(8))];
  const [v, setV] = useState<VitalDay>(saved ?? {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pickDate = (d: string) => {
    setDate(d);
    setV(months.find((m) => m.id === `${programNo}_${monthOf(d)}`)?.days?.[Number(d.slice(8))] ?? {});
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (!date || date > today()) return setError('Choose today or an earlier date.');
    const clean: VitalDay = {};
    for (const r of VITAL_ROWS) {
      const x = (v[r.key] ?? '').trim();
      if (!x) continue;
      const problem = impossible(r.key, x);
      if (problem) return setError(`${rowLabel(r)}: ${problem}.`);
      clean[r.key] = x.replace(/\s/g, '');
    }
    if (!Object.keys(clean).length && !saved) return setError('Enter at least one value.');
    setBusy(true);
    setError('');
    try {
      const month = monthOf(date);
      const id = `${programNo}_${month}`;
      const ref = doc(db, 'residents', resident.id, 'vitals', id);
      // Two steps in one save: make sure the month exists, then replace only this day.
      const batch = writeBatch(db);
      batch.set(ref, { id, programNo, month }, { merge: true });
      batch.update(ref, { [`days.${Number(date.slice(8))}`]: { ...clean, by: profile.name, at: new Date().toISOString() } });
      await batch.commit();
      await logActivity(profile, saved ? 'Changed vital signs' : 'Recorded vital signs', `${resident.fullName} (${formatDate(date)})`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      setBusy(false);
    }
  }

  const field = (key: VitalField) => {
    const r = VITAL_ROWS.find((x) => x.key === key)!;
    const problem = impossible(key, v[key]);
    return (
      <div key={key}>
        <Field label={`${rowLabel(r)} (${r.unit})`}>
          <input
            inputMode={key.startsWith('bp') ? 'text' : 'decimal'}
            placeholder={r.hint}
            value={v[key] ?? ''}
            onChange={(e) => setV({ ...v, [key]: e.target.value })}
          />
        </Field>
        <span className="field-note">{problem ? <em>{problem}</em> : <VitalFlag flag={flagOf(key, v[key], limits)} />}</span>
      </div>
    );
  };

  return (
    <Modal title="Record vital signs" onClose={onClose}>
      <form onSubmit={submit} className="form-stack">
        <Field label="Date">
          <input type="date" value={date} max={today()} onChange={(e) => pickDate(e.target.value)} required />
        </Field>
        {saved?.by && (
          <p className="muted small-text">
            <Pencil size={12} aria-hidden /> Already recorded by {saved.by}. Saving replaces this day.
          </p>
        )}
        <div className="vital-fields">{VITAL_ROWS.map((r) => field(r.key))}</div>
        {error && <div className="error">{error}</div>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save vital signs'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
