import { useMemo } from 'react';
import { PATIENT_CONDITIONS, bmi } from '../../lib/intakeSchema';
import { dayInMonth, formatDate, localDate } from '../../lib/dates';
import { useSetting } from '../../lib/settings';
import { useResidentCollection } from '../../lib/useResidentCollection';
import { DEFAULT_LIMITS, flagOf, type VitalField } from '../../lib/vitals';
import VitalFlag from '../medical/VitalFlag';
import type { ProgramRecord, VitalMonth } from '../../types';

/** Overview card: the newest value of each vital sign, from the intake form or the daily sheet, whichever is later. */
export default function LatestMedical({ residentId, programNo, program }: { residentId: string; programNo: number; program: ProgramRecord | undefined }) {
  const d = program?.intake;
  const { value: limits } = useSetting('vitalLimits', DEFAULT_LIMITS);
  const { data: months } = useResidentCollection<VitalMonth>(residentId, 'vitals');

  const latest = useMemo(() => {
    const out: Partial<Record<string, { value: string; date: string }>> = {};
    const intakeDate = (d?.admittedAt || '').slice(0, 10) || (program?.intakeUpdatedAt ? localDate(program.intakeUpdatedAt) : '');
    const put = (k: string, value: string | undefined, date: string) => {
      if (value && (!out[k] || date >= out[k]!.date)) out[k] = { value, date };
    };
    put('bp', d?.bp, intakeDate);
    put('pr', d?.pr, intakeDate);
    put('rr', d?.rr, intakeDate);
    put('temp', d?.temp, intakeDate);
    put('spo2', d?.spo2, intakeDate);
    put('weight', d?.weight, intakeDate);
    put('bs', d?.rbs, intakeDate);
    for (const m of months.filter((x) => x.programNo === programNo).sort((a, b) => a.month.localeCompare(b.month))) {
      for (const [day, v] of Object.entries(m.days ?? {}).sort((a, b) => Number(a[0]) - Number(b[0]))) {
        const date = dayInMonth(m.month, Number(day));
        put('bp', v.bpAm, date);
        put('bp', v.bpHs, date);
        put('bs', v.bsAm, date);
        put('bs', v.bsPm, date);
        put('bs', v.bsHs, date);
        for (const k of ['pr', 'rr', 'temp', 'spo2', 'weight'] as const) put(k, v[k], date);
      }
    }
    return out;
  }, [d, months, program?.intakeUpdatedAt, programNo]);

  const weight = latest.weight;
  const bmiValue = bmi(d?.height, weight?.value);
  const rows: { key: VitalField | 'bp' | 'bs' | 'bmi' | 'height'; label: string; value?: string; unit?: string; date?: string }[] = [
    { key: 'bp', label: 'Blood pressure', value: latest.bp?.value, date: latest.bp?.date },
    { key: 'temp', label: 'Temperature', value: latest.temp?.value, unit: '°C', date: latest.temp?.date },
    { key: 'pr', label: 'Pulse rate', value: latest.pr?.value, date: latest.pr?.date },
    { key: 'rr', label: 'Respiratory rate', value: latest.rr?.value, date: latest.rr?.date },
    { key: 'spo2', label: 'Oxygen (SpO2)', value: latest.spo2?.value, unit: '%', date: latest.spo2?.date },
    { key: 'bs', label: 'Blood sugar', value: latest.bs?.value, unit: 'mg/dL', date: latest.bs?.date },
    { key: 'height', label: 'Height', value: d?.height, unit: 'cm' },
    { key: 'weight', label: 'Weight', value: weight?.value, unit: 'kg', date: weight?.date },
    { key: 'bmi', label: 'BMI', value: bmiValue, date: weight?.date },
  ];
  const conditions = PATIENT_CONDITIONS.filter((c) => d?.conditions?.[c.key]).map((c) => c.label);
  const shown = rows.filter((r) => r.value);

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="card-title">Latest medical information</h2>
      </div>
      {!shown.length && !d?.allergies && !conditions.length ? (
        <p className="muted">No medical details yet. They appear here from the intake form and the daily vital signs.</p>
      ) : (
        <div className="form-stack">
          {shown.length > 0 && (
            <div className="info-grid compact">
              {shown.map((r) => {
                const f = r.key === 'height' ? '' : flagOf(r.key, r.value, limits);
                return (
                  <div className={f ? 'info abnormal' : 'info'} key={r.key}>
                    <small>{r.label}</small>
                    <strong>
                      {r.value} {r.unit} <VitalFlag flag={f} />
                    </strong>
                    {r.date && <small>{formatDate(r.date)}</small>}
                  </div>
                );
              })}
            </div>
          )}
          {d?.allergies && (
            <p>
              <strong>Allergies:</strong> {d.allergies}
            </p>
          )}
          {conditions.length > 0 && (
            <p>
              <strong>Known conditions:</strong> {conditions.join(', ')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
