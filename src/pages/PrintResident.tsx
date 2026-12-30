import { useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import PrintShell, { PrintRow } from '../components/print/PrintShell';
import { Empty, Spinner } from '../components/ui';
import { ageOn } from '../lib/ageCheck';
import { addMonths, clock, dayInMonth, daysInMonth, formatDate, monthLabel, monthOf, today } from '../lib/dates';
import { markShort, sortedRows } from '../lib/meds';
import { canViewCharts } from '../lib/permissions';
import { currentProgramNo, ordinal } from '../lib/programs';
import { useSetting } from '../lib/settings';
import { BELONGING_GROUPS } from '../lib/stock';
import { useResident } from '../lib/useResident';
import { useResidentCollection } from '../lib/useResidentCollection';
import { DEFAULT_LIMITS, VITAL_ROWS, flagOf } from '../lib/vitals';
import type { MedMonth, NurseNote, Resident, StockItem, VitalMonth } from '../types';

const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** Printouts about one resident. Each follows the paper form the center uses. */
export default function PrintResident() {
  const { id, kind } = useParams();
  const [params] = useSearchParams();
  const { profile } = useAuth();
  const resident = useResident(id);
  if (!profile) return null;
  if (resident === undefined) return <Spinner />;
  if (resident === null) return <Empty text="Resident not found, or you do not have access." />;
  const programNo = Number(params.get('program')) || currentProgramNo(resident);
  const asked = params.get('month') ?? '';
  const month = /^\d{4}-\d{2}$/.test(asked) ? asked : monthOf(today());
  const p = { resident, programNo, month };
  if (kind === 'belongings') return <BelongingsPrint {...p} />;
  if (!canViewCharts(profile.role)) return <Empty text="You do not have access to this printout." />;
  if (kind === 'vitals') return <VitalsPrint {...p} />;
  if (kind === 'medication') return <MedicationPrint {...p} />;
  if (kind === 'notes') return <NotesPrint {...p} />;
  return <Empty text="Unknown printout." />;
}

interface P {
  resident: Resident;
  programNo: number;
  month: string;
}

function Who({ resident, programNo }: { resident: Resident; programNo: number }) {
  const age = ageOn(resident.birthDate);
  return (
    <div className="pr-who">
      <PrintRow label="Name" value={`${resident.fullName}${programNo > 1 ? ` (${ordinal(programNo)} program)` : ''}`} />
      <PrintRow label="Age" value={age === null ? '' : String(age)} />
      <PrintRow label="Date of admission" value={formatDate(resident.admissionDate)} />
    </div>
  );
}

/** Three months on one sheet, ending with the chosen month, like the paper. */
function VitalsPrint({ resident, programNo, month }: P) {
  const { data, loading } = useResidentCollection<VitalMonth>(resident.id, 'vitals');
  const { value: limits } = useSetting('vitalLimits', DEFAULT_LIMITS);
  if (loading) return <Spinner />;
  return (
    <PrintShell title="Vital signs monitoring sheet" landscape>
      <Who resident={resident} programNo={programNo} />
      {[-2, -1, 0].map((n) => {
        const m = addMonths(month, n);
        const days = data.find((x) => x.id === `${programNo}_${m}`)?.days ?? {};
        return (
          <table key={m} className="pr-grid">
            <thead>
              <tr>
                <th className="lead">{monthLabel(m)}</th>
                {DAYS.map((d) => (
                  <th key={d}>{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {VITAL_ROWS.map((r) => (
                <tr key={r.key}>
                  <th className="lead">
                    {r.group} {r.slot}
                  </th>
                  {DAYS.map((d) => {
                    const v = days[d]?.[r.key];
                    const f = flagOf(r.key, v, limits);
                    const bp = r.key.startsWith('bp') && v?.includes('/');
                    return (
                      <td key={d} className={f ? 'odd' : undefined}>
                        {bp ? (
                          <>
                            {v!.split('/')[0]}/<br />
                            {v!.split('/')[1]}
                          </>
                        ) : (
                          v
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
      <p className="pr-note">
        Boxed bold values are outside the normal range{limits.confirmedBy ? ` set by ${limits.confirmedBy}` : ' (common adult ranges, not yet confirmed by the nurse)'}. AM morning, PM afternoon, HS bedtime.
      </p>
    </PrintShell>
  );
}

function MedicationPrint({ resident, programNo, month }: P) {
  const { data, loading } = useResidentCollection<MedMonth>(resident.id, 'medSheets');
  if (loading) return <Spinner />;
  const rows = sortedRows(data.find((x) => x.id === `${programNo}_${month}`)?.rows);
  const blanks = Math.max(0, 18 - rows.length);
  const last = daysInMonth(month);
  return (
    <PrintShell title={`Medication sheet, ${monthLabel(month)}`} landscape>
      <Who resident={resident} programNo={programNo} />
      <table className="pr-grid med">
        <thead>
          <tr>
            <th className="lead">Name of medicine</th>
            <th className="dose">Dose</th>
            <th className="dose">Time</th>
            {DAYS.map((d) => (
              <th key={d} className={d > last ? 'off' : undefined}>
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th className="lead">
                {r.medicine}
                {r.stopped ? ` (stopped ${formatDate(r.stopped)})` : ''}
              </th>
              <td className="dose">{r.dose}</td>
              <td className="dose">{r.time}</td>
              {DAYS.map((d) => (
                <td key={d} className={d > last || (r.stopped && dayInMonth(month, d) > r.stopped) ? 'off' : undefined}>
                  {markShort(r.marks?.[d]?.v)}
                </td>
              ))}
            </tr>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <tr key={`b${i}`}>
              <th className="lead">&nbsp;</th>
              <td />
              <td />
              {DAYS.map((d) => (
                <td key={d} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="pr-note">✓ Given &nbsp;&nbsp; R Refused &nbsp;&nbsp; NS No stock &nbsp;&nbsp; H On hold</p>
    </PrintShell>
  );
}

function NotesPrint({ resident, programNo }: P) {
  const { data, loading } = useResidentCollection<NurseNote>(resident.id, 'nurseNotes');
  if (loading) return <Spinner />;
  const notes = data.filter((n) => n.programNo === programNo).sort((a, b) => a.at.localeCompare(b.at));
  return (
    <PrintShell title="Nurse's notes">
      <Who resident={resident} programNo={programNo} />
      <table className="pr-table notes">
        <thead>
          <tr>
            <th>Date and time</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {notes.map((n) => (
            <tr key={n.id}>
              <td>
                {formatDate(n.at)}
                <br />
                {clock(n.at.slice(11, 16))}
              </td>
              <td>
                <span className="pre">{n.note}</span>
                <i>{n.by}</i>
              </td>
            </tr>
          ))}
          {notes.length === 0 && (
            <tr>
              <td colSpan={2}>No notes yet.</td>
            </tr>
          )}
        </tbody>
      </table>
    </PrintShell>
  );
}

function BelongingsPrint({ resident, programNo }: P) {
  const { data, loading } = useResidentCollection<StockItem>(resident.id, 'belongings');
  if (loading) return <Spinner />;
  const items = data.filter((i) => (i.programNo ?? 1) === programNo).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const show = (m?: { qty: number; date: string } | null) => (m ? `${m.qty} (${formatDate(m.date)})` : '');
  return (
    <PrintShell title="Resident's belongings">
      <Who resident={resident} programNo={programNo} />
      <PrintRow label="As of" value={formatDate(today())} />
      <table className="pr-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>To bring</th>
            <th>In stock</th>
            <th>Last in</th>
            <th>Last out</th>
          </tr>
        </thead>
        <tbody>
          {[...new Set([...BELONGING_GROUPS, ...items.map((i) => i.category)])].map((g) => {
            const list = items.filter((i) => i.category === g);
            return list.length
              ? [
                  <tr key={g} className="group">
                    <td colSpan={5}>{g}</td>
                  </tr>,
                  ...list.map((i) => (
                    <tr key={i.id}>
                      <td>
                        {i.name}
                        {i.note ? ` (${i.note.toLowerCase()})` : ''}
                      </td>
                      <td>{i.min ? `${i.min} ${i.unit}` : ''}</td>
                      <td>
                        <b>{i.qty}</b> {i.unit}
                      </td>
                      <td>{show(i.lastIn)}</td>
                      <td>{show(i.lastOut)}</td>
                    </tr>
                  )),
                ]
              : null;
          })}
          {items.length === 0 && (
            <tr>
              <td colSpan={5}>No belongings listed yet.</td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="pr-signs">
        <div>
          <span className="pr-line" />
          Received by
        </div>
        <div>
          <span className="pr-line" />
          Family member
        </div>
      </div>
    </PrintShell>
  );
}
