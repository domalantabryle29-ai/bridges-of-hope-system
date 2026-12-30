import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, X } from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { useAuth } from '../../auth/AuthContext';
import { logActivity } from '../../lib/activity';
import { daysBetween, formatDate, today } from '../../lib/dates';
import { DEFAULT_REMINDERS } from '../../lib/alerts';
import { useRecordTypes } from '../../lib/recordTypes';
import { useSetting } from '../../lib/settings';
import ManageTypes from './ManageTypes';
import type { Milestone, Resident } from '../../types';

/* Program steps: what must happen and by when. Steps close to their date show in Alerts and the Calendar. */
export default function Timeline({ resident, canEdit }: { resident: Resident; canEdit: boolean }) {
  const { profile } = useAuth();
  const allSteps = useRecordTypes().steps;
  const steps = allSteps.filter((s) => !s.hidden);
  const { value: reminders } = useSetting('reminders', DEFAULT_REMINDERS);
  const [managing, setManaging] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState(today());
  const now = today();

  async function save(milestones: Milestone[], action: string, target: string) {
    if (!profile) return;
    await updateDoc(doc(db, 'residents', resident.id), { milestones });
    await logActivity(profile, action, `${resident.fullName}: ${target}`);
  }

  const toggle = (m: Milestone) =>
    save(
      resident.milestones.map((x) => {
        if (x.id !== m.id) return x;
        // Firestore does not accept `undefined`, so drop doneAt instead of blanking it
        const { doneAt: _old, ...rest } = x;
        return m.done ? { ...rest, done: false } : { ...rest, done: true, doneAt: now };
      }),
      m.done ? 'Re-opened milestone' : 'Completed milestone',
      m.title,
    );

  const changeDate = (m: Milestone, dueDate: string) =>
    save(resident.milestones.map((x) => (x.id === m.id ? { ...x, dueDate } : x)), 'Changed milestone date', m.title);

  const remove = (m: Milestone) =>
    save(resident.milestones.filter((x) => x.id !== m.id), 'Removed milestone', m.title);

  async function add() {
    if (!title.trim()) return;
    const m: Milestone = { id: `c${Date.now()}`, title: title.trim(), dueDate: due, done: false, custom: true };
    await save([...resident.milestones, m], 'Added milestone', m.title);
    setTitle('');
  }

  const sorted = [...resident.milestones].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const doneCount = sorted.filter((m) => m.done).length;
  const pct = sorted.length ? Math.round((doneCount / sorted.length) * 100) : 0;

  return (
    <div className="card">
      <h2 className="card-title">Program steps</h2>
      <div className="progress-row">
        <strong>
          {doneCount} of {sorted.length} steps done
        </strong>
        <span>{pct}%</span>
      </div>
      <div className="bar">
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small-text">
        The first dates come from the admission date. {canEdit && 'You can change any date and add more steps.'}
      </p>

      <ul className="timeline">
        {sorted.map((m) => {
          const diff = daysBetween(now, m.dueDate);
          const state = m.done ? 'done' : diff < 0 ? 'overdue' : diff <= reminders.leadDays ? 'soon' : 'later';
          const label = m.done
            ? `Done ${formatDate(m.doneAt)}`
            : diff < 0
              ? `${-diff} day${diff === -1 ? '' : 's'} overdue`
              : diff === 0
                ? 'Due today'
                : `Due in ${diff} day${diff === 1 ? '' : 's'}`;
          return (
            <li key={m.id} className={`tl ${state}`}>
              <input
                type="checkbox"
                checked={m.done}
                disabled={!canEdit}
                onChange={() => toggle(m)}
                aria-label={`Mark "${m.title}" ${m.done ? 'not done' : 'done'}`}
              />
              <div className="tl-main">
                <strong>{m.title}</strong>
                <span className={`tag ${state === 'done' ? 'success' : state === 'overdue' ? 'danger' : state === 'soon' ? 'warning' : 'neutral'}`}>
                  {state === 'done' && <CheckCircle2 size={12} aria-hidden />}
                  {state === 'overdue' && <AlertTriangle size={12} aria-hidden />}
                  {(state === 'soon' || state === 'later') && <Clock size={12} aria-hidden />}
                  {label}
                </span>
              </div>
              {canEdit ? (
                <input
                  type="date"
                  className="tl-date"
                  aria-label={`Due date for ${m.title}`}
                  value={m.dueDate}
                  onChange={(e) => changeDate(m, e.target.value)}
                />
              ) : (
                <span className="muted">{formatDate(m.dueDate)}</span>
              )}
              {canEdit && m.custom && (
                <button className="icon-btn" onClick={() => remove(m)} aria-label={`Remove ${m.title}`}>
                  <X size={16} aria-hidden />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {canEdit && (
        <div className="add-row">
          <input list="program-steps" aria-label="Step to add" placeholder="Choose or type a step…" value={title} onChange={(e) => setTitle(e.target.value)} />
          <datalist id="program-steps">
            {steps.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
          <input type="date" aria-label="Target date" value={due} onChange={(e) => setDue(e.target.value)} />
          <button className="btn" onClick={add}>
            Add step
          </button>
          {profile?.role === 'admin' && (
            <button className="btn" onClick={() => setManaging(true)}>
              Edit list
            </button>
          )}
        </div>
      )}
      {managing && <ManageTypes area="steps" types={allSteps} onClose={() => setManaging(false)} />}
    </div>
  );
}

