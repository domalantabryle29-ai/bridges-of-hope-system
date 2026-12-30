import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Printer, Save } from 'lucide-react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { canEditSection } from '../lib/permissions';
import { logActivity } from '../lib/activity';
import { currentProgramNo, ensureProgram, ordinal, usePrograms } from '../lib/programs';
import {
  CIVIL_STATUS,
  DRUG_TESTS,
  FAMILY_CONDITIONS,
  INTAKE_STEPS,
  LEGAL_FLAGS,
  MENTAL_STATUS,
  PATIENT_CONDITIONS,
  PHYSICAL,
  ageFrom,
  bmi,
} from '../lib/intakeSchema';
import { Empty, Field, PageHeader, Spinner } from '../components/ui';
import { Stepper } from '../components/Stepper';
import { ChipGroup, Section, TextArea, TextInput, toggleIn } from '../components/form';
import ConditionGrid from '../components/intake/ConditionGrid';
import SubstanceBlock from '../components/intake/SubstanceBlock';
import { formatDate } from '../lib/dates';
import type { IntakeData, Resident } from '../types';

const localNow = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

type StepKey = (typeof INTAKE_STEPS)[number]['key'];

export default function IntakeForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [resident, setResident] = useState<Resident | null | undefined>(undefined);
  const { programs, loading } = usePrograms(id, true);
  const [data, setData] = useState<IntakeData | null>(null);
  const [step, setStep] = useState<StepKey>('personal');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db, 'residents', id),
      (snap) => setResident(snap.exists() ? { ...(snap.data() as Resident), id: snap.id } : null),
      () => setResident(null),
    );
  }, [id]);

  const programNo = Number(params.get('program')) || (resident ? currentProgramNo(resident) : 1);
  const program = programs.find((p) => p.no === programNo);

  // Load the saved form once. After that the person typing owns the state.
  useEffect(() => {
    if (data || !resident || loading) return;
    const saved = program?.intake ?? {};
    setData({
      ...saved,
      nurseOnDuty: saved.nurseOnDuty ?? (profile?.role === 'nurse' ? profile.name : ''),
      admittedAt: saved.admittedAt ?? localNow(),
    });
  }, [data, resident, loading, program, profile]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const age = useMemo(() => ageFrom(resident?.birthDate), [resident?.birthDate]);

  if (!profile) return null;
  if (resident === undefined || loading || (resident && !data)) return <Spinner />;
  if (resident === null || !data) return <Empty text="Resident not found, or you do not have access." />;
  if (!canEditSection(profile.role, 'medical')) {
    return (
      <div className="card">
        <p>Only the nurse or an administrator can fill in the intake interview.</p>
        <Link className="btn" to={`/residents/${resident.id}`}>
          Back to the profile
        </Link>
      </div>
    );
  }

  const set = <K extends keyof IntakeData>(k: K, v: IntakeData[K]) => {
    setData({ ...data, [k]: v });
    setDirty(true);
    setFlash('');
  };

  async function save(finish: boolean): Promise<boolean> {
    if (!resident || !profile || !data) return false;
    setBusy(true);
    setError('');
    try {
      const status = finish ? 'complete' : program?.intakeStatus === 'complete' ? 'complete' : 'draft';
      const intake: IntakeData = JSON.parse(JSON.stringify({ ...data, ...(finish ? { signedAt: new Date().toISOString() } : {}) }));
      await ensureProgram(resident.id, programNo, resident.admissionDate);
      await updateDoc(doc(db, 'residents', resident.id, 'programs', String(programNo)), {
        intake,
        intakeStatus: status,
        intakeUpdatedAt: new Date().toISOString(),
        intakeUpdatedBy: profile.name,
      });
      await logActivity(profile, finish ? 'Completed intake interview' : 'Saved intake interview', resident.fullName);
      setDirty(false);
      setFlash(finish ? 'Intake form marked complete.' : 'Saved.');
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const idx = INTAKE_STEPS.findIndex((s) => s.key === step);
  const goTo = async (key: StepKey) => {
    if (dirty && !(await save(false))) return;
    setStep(key);
    window.scrollTo({ top: 0 });
  };
  const female = resident.sex === 'Female';

  return (
    <>
      <p>
        <Link to={`/residents/${resident.id}`} className="back-link">
          <ArrowLeft size={16} aria-hidden /> {resident.fullName}
        </Link>
      </p>
      <PageHeader
        title="Intake interview form"
        subtitle={`${resident.fullName} · ${ordinal(programNo)} program${program?.intakeStatus === 'complete' ? ' · complete' : ''}`}
        actions={
          <Link className="btn" to={`/residents/${resident.id}/intake/print?program=${programNo}`} target="_blank" rel="noopener">
            <Printer size={16} aria-hidden /> Print preview
          </Link>
        }
      />
      <Stepper
        steps={INTAKE_STEPS.map((s) => ({ key: s.key, label: s.label }))}
        current={step}
        onSelect={(k) => void goTo(k as StepKey)}
      />

      <div className="card form-stack">
        {step === 'personal' && (
          <>
            <div className="identity-strip">
              <div className="info"><small>Full name</small><strong>{resident.fullName}</strong></div>
              <div className="info"><small>Age</small><strong>{age || '-'}</strong></div>
              <div className="info"><small>Gender</small><strong>{resident.sex}</strong></div>
              <div className="info"><small>Birthday</small><strong>{formatDate(resident.birthDate)}</strong></div>
            </div>
            <p className="muted small-text">These come from the profile. Use Edit on the profile to change them.</p>
            <Section title="Interview details">
              <div className="form-grid">
                <TextInput label="Psychiatrist | IM" value={data.psychiatrist} onChange={(v) => set('psychiatrist', v)} />
                <TextInput label="Nurse on duty" value={data.nurseOnDuty} onChange={(v) => set('nurseOnDuty', v)} />
                <TextInput
                  label="Date and time of admission"
                  type="datetime-local"
                  value={data.admittedAt}
                  onChange={(v) => set('admittedAt', v)}
                />
              </div>
            </Section>
            <Section title="Personal information">
              <div className="form-grid">
                <TextInput label="Nickname" value={data.nickname} onChange={(v) => set('nickname', v)} />
                <TextInput label="Birthplace" value={data.birthplace} onChange={(v) => set('birthplace', v)} />
                <TextInput label="Address" full value={data.address} onChange={(v) => set('address', v)} />
                <TextInput label="Birth order" value={data.birthOrder} onChange={(v) => set('birthOrder', v)} placeholder="e.g. 2nd of 4" />
                <Field label="Civil status">
                  <select value={data.civilStatus ?? ''} onChange={(e) => set('civilStatus', e.target.value)}>
                    <option value="">Not set</option>
                    {CIVIL_STATUS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <TextInput label="Number of children" inputMode="numeric" value={data.numChildren} onChange={(v) => set('numChildren', v)} />
                <TextInput label="Occupation" value={data.occupation} onChange={(v) => set('occupation', v)} />
                <TextInput label="Religion" value={data.religion} onChange={(v) => set('religion', v)} />
                <TextInput label="Educational attainment" value={data.education} onChange={(v) => set('education', v)} />
                <TextInput label="Nationality" value={data.nationality} onChange={(v) => set('nationality', v)} />
                <TextInput label="Vaccine" value={data.vaccine} onChange={(v) => set('vaccine', v)} placeholder="e.g. COVID-19, 2 doses" />
              </div>
            </Section>
          </>
        )}

        {step === 'medical' && (
          <>
            <Section title="A. Patient's medical information">
              <div className="form-grid">
                <TextInput label="Known allergies" full value={data.allergies} onChange={(v) => set('allergies', v)} />
              </div>
              <h4 className="sub-head">Vital signs</h4>
              <div className="vitals-grid">
                <TextInput label="BP" value={data.bp} onChange={(v) => set('bp', v)} placeholder="120/80" />
                <TextInput label="PR" inputMode="numeric" value={data.pr} onChange={(v) => set('pr', v)} />
                <TextInput label="RR" inputMode="numeric" value={data.rr} onChange={(v) => set('rr', v)} />
                <TextInput label="Temp (°C)" inputMode="decimal" value={data.temp} onChange={(v) => set('temp', v)} />
                <TextInput label="SpO2 (%)" inputMode="numeric" value={data.spo2} onChange={(v) => set('spo2', v)} />
                <TextInput label="Height (cm)" inputMode="decimal" value={data.height} onChange={(v) => set('height', v)} />
                <TextInput label="Weight (kg)" inputMode="decimal" value={data.weight} onChange={(v) => set('weight', v)} />
                <Field label="BMI (automatic)">
                  <input value={bmi(data.height, data.weight)} readOnly placeholder="-" />
                </Field>
                <TextInput label="RBS" inputMode="decimal" value={data.rbs} onChange={(v) => set('rbs', v)} />
              </div>
              <div className="form-grid">
                <TextArea label="Hospitalization" rows={2} full={false} value={data.hospitalization} onChange={(v) => set('hospitalization', v)} />
                <TextArea label="Fracture" rows={2} full={false} value={data.fracture} onChange={(v) => set('fracture', v)} />
                <TextArea label="Surgery" rows={2} full={false} value={data.surgery} onChange={(v) => set('surgery', v)} />
                <TextArea label="Accidents" rows={2} full={false} value={data.accidents} onChange={(v) => set('accidents', v)} />
                <TextArea label="Medications at home / maintenance" value={data.maintenance} onChange={(v) => set('maintenance', v)} />
              </div>
            </Section>
            <Section title="Medical history" hint="Tap every condition that applies.">
              <ConditionGrid
                legend="Medical history conditions"
                defs={PATIENT_CONDITIONS}
                value={data.conditions}
                onChange={(v) => set('conditions', v)}
              />
              <TextInput label="Others (please specify)" value={data.conditionsOther} onChange={(v) => set('conditionsOther', v)} />
            </Section>
          </>
        )}

        {step === 'family' && (
          <Section title="B. Family history" hint="Tap every condition that runs in the family.">
            <ConditionGrid
              legend="Family history conditions"
              defs={FAMILY_CONDITIONS}
              value={data.familyConditions}
              onChange={(v) => set('familyConditions', v)}
            />
            <TextInput label="Others (please specify)" value={data.familyOther} onChange={(v) => set('familyOther', v)} />
          </Section>
        )}

        {step === 'legalDrug' && (
          <>
            <Section title="Legal history">
              <TextArea label="Jail history" value={data.jailHistory} onChange={(v) => set('jailHistory', v)} />
              <ChipGroup
                legend="Legal status"
                options={LEGAL_FLAGS}
                selected={data.legalFlags ?? []}
                onToggle={(o) => set('legalFlags', toggleIn(data.legalFlags, o))}
              />
              {(data.legalFlags ?? []).length > 0 && (
                <TextArea label="Please give details" value={data.legalDetails} onChange={(v) => set('legalDetails', v)} />
              )}
            </Section>

            <Section title="Drug history">
              <TextArea label="Previous rehabilitation center" value={data.previousRehab} onChange={(v) => set('previousRehab', v)} />
              <Field label="Drug test result">
                <ChipGroup
                  legend="Drug test result"
                  options={DRUG_TESTS}
                  selected={data.drugTests ?? []}
                  onToggle={(o) => set('drugTests', toggleIn(data.drugTests, o))}
                />
              </Field>
              <TextInput label="Other test result" value={data.drugTestOther} onChange={(v) => set('drugTestOther', v)} />
              {female && (
                <div className="form-grid">
                  <TextInput label="Pregnancy test" value={data.pregnancyTest} onChange={(v) => set('pregnancyTest', v)} />
                  <TextInput label="LMP" value={data.lmp} onChange={(v) => set('lmp', v)} />
                  <TextInput label="GPM" value={data.gpm} onChange={(v) => set('gpm', v)} />
                </div>
              )}
              <SubstanceBlock title="Methamphetamine (MET)" value={data.met} onChange={(v) => set('met', v)} />
              <SubstanceBlock title="Tetrahydrocannabinol (THC)" value={data.thc} onChange={(v) => set('thc', v)} />
              <SubstanceBlock
                title="Others"
                value={data.otherDrug}
                onChange={(v) => set('otherDrug', v)}
                fields={[{ key: 'type', label: 'Which drug' }, { key: 'started', label: 'Started' }, { key: 'frequency', label: 'Frequency' }, { key: 'lastIntake', label: 'Last intake' }]}
              />
              <SubstanceBlock title="Smoking history" value={data.smoking} onChange={(v) => set('smoking', v)} />
              <SubstanceBlock
                title="Alcohol history"
                value={data.alcohol}
                onChange={(v) => set('alcohol', v)}
                fields={[{ key: 'started', label: 'Started' }, { key: 'frequency', label: 'Frequency' }, { key: 'lastIntake', label: 'Last intake' }, { key: 'type', label: 'Type' }]}
              />
              <SubstanceBlock
                title="Gambling history"
                value={data.gambling}
                onChange={(v) => set('gambling', v)}
                fields={[{ key: 'amountSpent', label: 'Amount spent' }, { key: 'type', label: 'Type' }, { key: 'started', label: 'Started' }, { key: 'frequency', label: 'Frequency' }, { key: 'sourceOfFunds', label: 'Source of funds (where the money comes from)' }]}
              />
              <TextInput
                label="Source of family income (salary, business, loan, allowance, others)"
                value={data.familyIncome}
                onChange={(v) => set('familyIncome', v)}
              />
            </Section>
          </>
        )}

        {step === 'mentalPhysical' && (
          <>
            <Section title="Mental status">
              <ChipGroup
                legend="Mental status"
                options={MENTAL_STATUS}
                selected={data.mentalStatus ?? []}
                onToggle={(o) => set('mentalStatus', toggleIn(data.mentalStatus, o))}
              />
              <TextArea label="Remarks" value={data.mentalRemarks} onChange={(v) => set('mentalRemarks', v)} />
            </Section>
            <Section title="Physical assessment">
              <ChipGroup
                legend="Physical assessment"
                options={PHYSICAL}
                selected={data.physical ?? []}
                onToggle={(o) => set('physical', toggleIn(data.physical, o))}
              />
              <TextArea
                label="Indicate if the injuries are from the retrieval or from before it"
                value={data.physicalNote}
                onChange={(v) => set('physicalNote', v)}
              />
              <TextArea label="Other information (for example tattoos)" value={data.otherInfo} onChange={(v) => set('otherInfo', v)} />
            </Section>
          </>
        )}

        {step === 'review' && (
          <Section title="Review and sign">
            <ul className="review-list">
              <li>Vital signs: {[data.bp, data.pr, data.rr, data.temp].filter(Boolean).length ? 'entered' : <em>not entered yet</em>}</li>
              <li>Medical conditions ticked: {Object.keys(data.conditions ?? {}).length}</li>
              <li>Family conditions ticked: {Object.keys(data.familyConditions ?? {}).length}</li>
              <li>Drug test: {(data.drugTests ?? []).length ? (data.drugTests ?? []).join(', ') : <em>none ticked</em>}</li>
              <li>Mental status items: {(data.mentalStatus ?? []).length}</li>
              <li>Physical assessment items: {(data.physical ?? []).length}</li>
            </ul>
            <p className="muted small-text">
              Blank fields are allowed. Mark the form complete when the interview is finished. It can still be edited afterwards.
            </p>
            <TextInput
              label="Signature of nurse on duty (type the full name)"
              value={data.nurseSignature}
              onChange={(v) => set('nurseSignature', v)}
            />
          </Section>
        )}

        {error && <div className="error">{error}</div>}
        <div className="form-actions wrap">
          {flash && (
            <span className="ok" role="status">
              <Check size={16} aria-hidden /> {flash}
            </span>
          )}
          {idx > 0 && (
            <button className="btn" onClick={() => void goTo(INTAKE_STEPS[idx - 1]!.key)} disabled={busy}>
              Back
            </button>
          )}
          <button className="btn" onClick={() => void save(false)} disabled={busy}>
            <Save size={16} aria-hidden /> Save draft
          </button>
          {idx < INTAKE_STEPS.length - 1 ? (
            <button className="btn primary" onClick={() => void goTo(INTAKE_STEPS[idx + 1]!.key)} disabled={busy}>
              Next
            </button>
          ) : (
            <button
              className="btn primary"
              disabled={busy || !(data.nurseSignature ?? '').trim()}
              title={(data.nurseSignature ?? '').trim() ? undefined : 'Type the nurse’s name to sign first'}
              onClick={async () => {
                if (await save(true)) navigate(`/residents/${resident.id}`);
              }}
            >
              <Check size={16} aria-hidden /> Mark complete
            </button>
          )}
        </div>
      </div>
    </>
  );
}
