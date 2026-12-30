import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { canViewSection } from '../lib/permissions';
import { currentProgramNo, usePrograms } from '../lib/programs';
import { FAMILY_CONDITIONS, PATIENT_CONDITIONS, ageFrom, bmi, MENTAL_STATUS, PHYSICAL, DRUG_TESTS, LEGAL_FLAGS } from '../lib/intakeSchema';
import { Letterhead, PrintFooter } from '../components/print/PrintShell';
import { formatDate } from '../lib/dates';
import { Empty, Spinner } from '../components/ui';
import type { ConditionEntry, Resident, SubstanceHistory } from '../types';

const box = (on: boolean) => (on ? '[x]' : '[ ]');
const when = (iso?: string) => (iso ? `${formatDate(iso.slice(0, 10))} ${iso.slice(11, 16)}` : '');

/** Print layout that follows the paper Intake Interview Form. Opened in its own tab. */
export default function IntakePrint() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { profile } = useAuth();
  const [resident, setResident] = useState<Resident | null | undefined>(undefined);
  const { programs, loading } = usePrograms(id, true);

  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db, 'residents', id),
      (snap) => setResident(snap.exists() ? { ...(snap.data() as Resident), id: snap.id } : null),
      () => setResident(null),
    );
  }, [id]);

  if (!profile) return null;
  if (resident === undefined || loading) return <Spinner />;
  if (resident === null || !canViewSection(profile.role, 'medical')) return <Empty text="Resident not found, or you do not have access." />;

  const programNo = Number(params.get('program')) || currentProgramNo(resident);
  const d = programs.find((p) => p.no === programNo)?.intake ?? {};

  const Row = ({ label, value }: { label: string; value?: string }) => (
    <div className="pr-row">
      <span>{label}:</span>
      <b>{value || ''}</b>
    </div>
  );
  const Conditions = ({ defs, value }: { defs: typeof PATIENT_CONDITIONS; value?: Record<string, ConditionEntry> }) => (
    <div className="pr-cols">
      {defs.map((c) => {
        const e = value?.[c.key];
        const extra = e ? [c.meds && e.meds ? 'w/ meds' : '', e.note ?? ''].filter(Boolean).join(', ') : '';
        return (
          <div key={c.key}>
            {box(!!e)} {c.label}
            {extra ? ` (${extra})` : ''}
          </div>
        );
      })}
    </div>
  );
  const Substance = ({ title, v, fields }: { title: string; v?: SubstanceHistory; fields: [string, string][] }) => (
    <div className="pr-sub">
      <h4>{title}</h4>
      {fields.map(([k, l]) => (
        <Row key={k} label={l} value={v?.[k]} />
      ))}
    </div>
  );

  return (
    <div className="print-page">
      <div className="print-toolbar">
        <button className="btn primary" onClick={() => window.print()}>
          <Printer size={16} aria-hidden /> Print or save as PDF
        </button>
        <span className="muted small-text">Tip: in the print window, switch off "Headers and footers".</span>
      </div>

      <Letterhead />
      <h1 className="pr-title">Intake Interview Form</h1>
      <div className="pr-grid2">
        <Row label="Psychiatrist | IM" value={d.psychiatrist} />
        <Row label="Nurse on duty" value={d.nurseOnDuty} />
        <Row label="Date / time of admission" value={when(d.admittedAt)} />
      </div>

      <h2 className="pr-band">Personal information</h2>
      <div className="pr-grid2">
        <Row label="Full name" value={resident.fullName} />
        <Row label="Civil status" value={d.civilStatus} />
        <Row label="Nick name" value={d.nickname} />
        <Row label="No. of children" value={d.numChildren} />
        <Row label="Address" value={d.address} />
        <Row label="Occupation" value={d.occupation} />
        <Row label="Age" value={ageFrom(resident.birthDate)} />
        <Row label="Religion" value={d.religion} />
        <Row label="Gender" value={resident.sex} />
        <Row label="Educational attainment" value={d.education} />
        <Row label="Birthday" value={formatDate(resident.birthDate)} />
        <Row label="Nationality" value={d.nationality} />
        <Row label="Birthplace" value={d.birthplace} />
        <Row label="Vaccine" value={d.vaccine} />
        <Row label="Birth order" value={d.birthOrder} />
      </div>

      <h2 className="pr-band">Medical history</h2>
      <h3>A. Patient's medical information</h3>
      <Row label="Known allergies" value={d.allergies} />
      <div className="pr-vitals">
        <Row label="BP" value={d.bp} />
        <Row label="Ht" value={d.height ? `${d.height} cm` : ''} />
        <Row label="PR" value={d.pr} />
        <Row label="Wt" value={d.weight ? `${d.weight} kg` : ''} />
        <Row label="RR" value={d.rr} />
        <Row label="BMI" value={bmi(d.height, d.weight)} />
        <Row label="Temp" value={d.temp} />
        <Row label="RBS" value={d.rbs} />
        <Row label="SpO2" value={d.spo2} />
      </div>
      <Row label="Medications at home / maintenance" value={d.maintenance} />
      <Row label="Hospitalization" value={d.hospitalization} />
      <Row label="Fracture" value={d.fracture} />
      <Row label="Surgery" value={d.surgery} />
      <Row label="Accidents" value={d.accidents} />
      <Conditions defs={PATIENT_CONDITIONS} value={d.conditions} />
      <Row label="Others" value={d.conditionsOther} />

      <h3>B. Family history</h3>
      <Conditions defs={FAMILY_CONDITIONS} value={d.familyConditions} />
      <Row label="Others" value={d.familyOther} />

      <h2 className="pr-band">Legal history</h2>
      <Row label="Jail history" value={d.jailHistory} />
      <div className="pr-flags">
        {LEGAL_FLAGS.map((f) => (
          <span key={f}>
            {box((d.legalFlags ?? []).includes(f))} {f}
          </span>
        ))}
      </div>
      <Row label="Details" value={d.legalDetails} />

      <h2 className="pr-band">Drug history</h2>
      <Row label="Previous rehabilitation center" value={d.previousRehab} />
      <div className="pr-flags">
        <b>Drug test result:</b>
        {DRUG_TESTS.map((t) => (
          <span key={t}>
            {box((d.drugTests ?? []).includes(t))} {t}
          </span>
        ))}
        {d.drugTestOther && <span>Others: {d.drugTestOther}</span>}
      </div>
      {resident.sex === 'Female' && (
        <div className="pr-grid2">
          <Row label="Pregnancy test" value={d.pregnancyTest} />
          <Row label="LMP" value={d.lmp} />
          <Row label="GPM" value={d.gpm} />
        </div>
      )}
      <div className="pr-cols3">
        <Substance title="Methamphetamine (MET)" v={d.met} fields={[['started', 'Started'], ['frequency', 'Frequency'], ['lastIntake', 'Last intake']]} />
        <Substance title="Smoking history" v={d.smoking} fields={[['started', 'Started'], ['frequency', 'Frequency'], ['lastIntake', 'Last intake']]} />
        <Substance title="Gambling Hx" v={d.gambling} fields={[['amountSpent', 'Amount spent'], ['type', 'Type'], ['started', 'Started'], ['frequency', 'Frequency'], ['sourceOfFunds', 'Source of funds']]} />
        <Substance title="Tetrahydrocannabinol (THC)" v={d.thc} fields={[['started', 'Started'], ['frequency', 'Frequency'], ['lastIntake', 'Last intake']]} />
        <Substance title="Alcohol history" v={d.alcohol} fields={[['started', 'Started'], ['frequency', 'Frequency'], ['lastIntake', 'Last intake'], ['type', 'Type']]} />
        <Substance title="Others" v={d.otherDrug} fields={[['type', 'Drug'], ['started', 'Started'], ['frequency', 'Frequency'], ['lastIntake', 'Last intake']]} />
      </div>
      <Row label="Source of family income" value={d.familyIncome} />

      <h2 className="pr-band">Mental status</h2>
      <div className="pr-flags">
        {MENTAL_STATUS.map((m) => (
          <span key={m}>
            {box((d.mentalStatus ?? []).includes(m))} {m}
          </span>
        ))}
      </div>
      <Row label="Remarks" value={d.mentalRemarks} />

      <h2 className="pr-band">Physical assessment</h2>
      <div className="pr-flags">
        {PHYSICAL.map((m) => (
          <span key={m}>
            {box((d.physical ?? []).includes(m))} {m}
          </span>
        ))}
      </div>
      <Row label="Injuries from or prior to retrieval" value={d.physicalNote} />
      <Row label="Other information (tattoos, etc.)" value={d.otherInfo} />

      <div className="pr-sign">
        <div className="pr-line">{d.nurseSignature}</div>
        <span>Signature of nurse on duty{d.signedAt ? ` · ${formatDate(d.signedAt)}` : ''}</span>
      </div>

      <PrintFooter />
    </div>
  );
}
