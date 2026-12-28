import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Clock, Flag, FlagOff, Pencil, X } from 'lucide-react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { canEditResident, canEditSection, canViewSection, type Section } from '../lib/permissions';
import { logActivity } from '../lib/activity';
import { daysBetween, formatDate, today } from '../lib/dates';
import { Empty, Field, PageHeader, Spinner } from '../components/ui';
import ResidentForm from '../components/ResidentForm';
import { TRACK_LABELS, type Milestone, type Resident, type StaffUser } from '../types';

type Tab = 'overview' | 'timeline' | Section;

export default function ResidentDetail() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { data: staff } = useCollection<StaffUser>('users');
  const [resident, setResident] = useState<Resident | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('overview');
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db, 'residents', id),
      (snap) => setResident(snap.exists() ? ({ ...(snap.data() as Resident), id: snap.id }) : null),
      () => setResident(null),
    );
  }, [id]);

  if (!profile) return null;
  if (resident === undefined) return <Spinner />;
  if (resident === null) return <Empty text="Resident not found, or you do not have access." />;

  const role = profile.role;
  const canEdit = canEditResident(role);
  const caseholder = staff.find((s) => s.uid === resident.caseholderId)?.name ?? 'Unassigned';

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'overview', label: 'Overview', show: true },
    { key: 'timeline', label: 'Timeline', show: true },
    { key: 'admin', label: 'Admin', show: canViewSection(role, 'admin') },
    { key: 'medical', label: 'Medical', show: canViewSection(role, 'medical') },
    { key: 'program', label: 'Program', show: canViewSection(role, 'program') },
  ];

  async function toggleFlag() {
    if (!resident || !profile) return;
    const next = !resident.redFlag;
    const note = next ? window.prompt('Why does this resident need attention?', resident.redFlagNote) ?? '' : '';
    await updateDoc(doc(db, 'residents', resident.id), { redFlag: next, redFlagNote: note });
    await logActivity(profile, next ? 'Added red flag' : 'Removed red flag', resident.fullName);
  }

  return (
    <>
      <p>
        <Link to="/residents" className="back-link">
          <ArrowLeft size={16} aria-hidden /> All residents
        </Link>
      </p>
      <PageHeader
        title={resident.fullName}
        subtitle={`${TRACK_LABELS[resident.track]} · ${resident.addiction || 'concern not set'}`}
        actions={
          canEdit && (
            <>
              <button className="btn" onClick={toggleFlag}>
                {resident.redFlag ? <FlagOff size={16} aria-hidden /> : <Flag size={16} aria-hidden />}
                {resident.redFlag ? 'Remove red flag' : 'Red flag'}
              </button>
              <button className="btn" onClick={() => setEditing(true)}>
                <Pencil size={16} aria-hidden /> Edit
              </button>
            </>
          )
        }
      />

      {resident.redFlag && (
        <div className="notice danger" role="status">
          <Flag size={16} aria-hidden />
          <span>
            <strong>Needs attention:</strong> {resident.redFlagNote || 'no note added'}
          </span>
        </div>
      )}

      <div className="tabs">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button key={t.key} className={tab === t.key ? 'tab active' : 'tab'} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'overview' && (
        <div className="card info-grid">
          <Info label="Status" value={resident.status} />
          <Info label="Admission date" value={formatDate(resident.admissionDate)} />
          <Info
            label="Day in program"
            value={resident.status === 'active' ? String(daysBetween(resident.admissionDate, today()) + 1) : '-'}
          />
          <Info label="Room" value={resident.room || '-'} />
          <Info label="Caseholder" value={caseholder} />
          <Info label="Birth date" value={formatDate(resident.birthDate)} />
          <Info label="Sex" value={resident.sex} />
          <Info
            label="Milestones done"
            value={`${resident.milestones.filter((m) => m.done).length} / ${resident.milestones.length}`}
          />
        </div>
      )}

      {tab === 'timeline' && <Timeline resident={resident} canEdit={canEdit} />}

      {tab === 'admin' && (
        <SectionForm
          resident={resident}
          section="admin"
          fields={[
            { key: 'guardian', label: 'Guardian / family contact person' },
            { key: 'contact', label: 'Contact number' },
            { key: 'legal', label: 'Legal issues', multiline: true },
          ]}
        />
      )}
      {tab === 'medical' && (
        <SectionForm
          resident={resident}
          section="medical"
          fields={[
            { key: 'illnesses', label: 'Illnesses / conditions', multiline: true },
            { key: 'medicines', label: 'Medicines', multiline: true },
            { key: 'labs', label: 'Lab tests & drug test results', multiline: true },
          ]}
        />
      )}
      {tab === 'program' && (
        <SectionForm
          resident={resident}
          section="program"
          fields={[
            { key: 'behavior', label: 'Behavior notes', multiline: true },
            { key: 'incidents', label: 'Incidents', multiline: true },
            {
              key: 'dayPass',
              label: 'Day pass / day off',
              options: [
                ['none', 'None'],
                ['approved', 'Approved'],
                ['on_pass', 'Currently on pass'],
              ],
            },
          ]}
        />
      )}

      {editing && <ResidentForm existing={resident} staff={staff} onClose={() => setEditing(false)} />}
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="info">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

/* ---------- Timeline (feature 3) ---------- */
function Timeline({ resident, canEdit }: { resident: Resident; canEdit: boolean }) {
  const { profile } = useAuth();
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
      <div className="progress-row">
        <strong>
          {doneCount} of {sorted.length} milestones done
        </strong>
        <span>{pct}%</span>
      </div>
      <div className="bar">
        <div style={{ width: `${pct}%` }} />
      </div>
      <p className="muted small-text">
        Dates were generated from the admission date using a placeholder template. {canEdit && 'You can change any date.'}
      </p>

      <ul className="timeline">
        {sorted.map((m) => {
          const diff = daysBetween(now, m.dueDate);
          const state = m.done ? 'done' : diff < 0 ? 'overdue' : diff <= 7 ? 'soon' : 'later';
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
          <input placeholder="Add a custom milestone…" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          <button className="btn" onClick={add}>
            Add
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- Admin / Medical / Program sections ---------- */
interface FieldDef {
  key: string;
  label: string;
  multiline?: boolean;
  options?: [string, string][];
}

function SectionForm({ resident, section, fields }: { resident: Resident; section: Section; fields: FieldDef[] }) {
  const { profile } = useAuth();
  const initial = resident[section] as unknown as Record<string, string>;
  const [values, setValues] = useState<Record<string, string>>({ ...initial });
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setValues({ ...(resident[section] as unknown as Record<string, string>) });
  }, [resident, section]);

  if (!profile) return null;
  const editable = canEditSection(profile.role, section);

  async function save() {
    if (!profile) return;
    setError('');
    try {
      await updateDoc(doc(db, 'residents', resident.id), { [section]: values });
      await logActivity(profile, `Updated ${section} record`, resident.fullName);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  }

  return (
    <div className="card form-stack">
      {!editable && <p className="muted small-text">You can view this section but not edit it.</p>}
      {fields.map((f) => (
        <Field key={f.key} label={f.label}>
          {f.options ? (
            <select
              value={values[f.key] ?? ''}
              disabled={!editable}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            >
              {f.options.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          ) : f.multiline ? (
            <textarea
              rows={4}
              value={values[f.key] ?? ''}
              disabled={!editable}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            />
          ) : (
            <input
              value={values[f.key] ?? ''}
              disabled={!editable}
              onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
            />
          )}
        </Field>
      ))}
      {error && <div className="error">{error}</div>}
      {editable && (
        <div className="form-actions">
          {saved && (
            <span className="ok" role="status">
              <Check size={16} aria-hidden /> Saved
            </span>
          )}
          <button className="btn primary" onClick={save}>
            Save {section}
          </button>
        </div>
      )}
    </div>
  );
}
