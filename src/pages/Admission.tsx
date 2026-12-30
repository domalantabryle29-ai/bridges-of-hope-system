import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { canEditSection, canViewSection, canCreateResident } from '../lib/permissions';
import { admissionProgress } from '../lib/admission';
import { currentProgramNo, ensureProgram, usePrograms } from '../lib/programs';
import { Empty, PageHeader, Spinner } from '../components/ui';
import { Stepper } from '../components/Stepper';
import ContactPersons from '../components/resident/ContactPersons';
import RequirementsChecklist from '../components/resident/RequirementsChecklist';
import IntakeCard from '../components/resident/IntakeCard';
import { ADMISSION_STEPS } from './NewAdmission';
import type { Resident } from '../types';

// Steps 2 to 4 of the admission flow. The same pieces also live in the resident's profile.
export default function Admission() {
  const { id } = useParams();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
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

  const programNo = resident ? currentProgramNo(resident) : 1;
  const program = programs.find((p) => p.no === programNo);

  // Residents added before programs existed get their first program record on first open.
  useEffect(() => {
    if (resident && !loading && !program && profile && canCreateResident(profile.role)) {
      void ensureProgram(resident.id, programNo, resident.admissionDate);
    }
  }, [resident, loading, program, profile, programNo]);

  if (!profile) return null;
  if (resident === undefined || loading) return <Spinner />;
  if (resident === null) return <Empty text="Resident not found, or you do not have access." />;
  if (!canCreateResident(profile.role)) return <Navigate to={`/residents/${resident.id}`} replace />;

  const progress = admissionProgress(resident, program);
  const step = ADMISSION_STEPS.some((s) => s.key === params.get('step')) ? params.get('step')! : 'contacts';
  const idx = ADMISSION_STEPS.findIndex((s) => s.key === step);
  const go = (key: string) => setParams({ step: key }, { replace: true });
  const steps = ADMISSION_STEPS.map((s) => ({ ...s, done: progress[s.key as keyof typeof progress] === true }));

  return (
    <>
      <p>
        <Link to={`/residents/${resident.id}`} className="back-link">
          <ArrowLeft size={16} aria-hidden /> {resident.fullName}
        </Link>
      </p>
      <PageHeader
        title={`Admission: ${resident.fullName}`}
        subtitle="Every step can be done now or later. Progress is saved as you go."
      />
      <Stepper steps={steps} current={step} onSelect={go} />

      {step === 'basics' && <Navigate to={`/residents/${resident.id}`} replace />}

      {step === 'contacts' && <ContactPersons resident={resident} canEdit />}

      {step === 'requirements' && (
        <RequirementsChecklist resident={resident} program={program} programNo={programNo} canEdit />
      )}

      {step === 'intake' && (
        <IntakeCard
          resident={resident}
          program={program}
          programNo={programNo}
          canEdit={canEditSection(profile.role, 'medical')}
          canView={canViewSection(profile.role, 'medical')}
        />
      )}

      <div className="form-actions">
        {idx > 1 && (
          <button className="btn" onClick={() => go(ADMISSION_STEPS[idx - 1]!.key)}>
            Back
          </button>
        )}
        <Link to={`/residents/${resident.id}`} className="btn">
          Finish later
        </Link>
        {idx < ADMISSION_STEPS.length - 1 ? (
          <button className="btn primary" onClick={() => go(ADMISSION_STEPS[idx + 1]!.key)}>
            Next
          </button>
        ) : (
          <button className="btn primary" onClick={() => navigate(`/residents/${resident.id}`)}>
            Go to profile
          </button>
        )}
      </div>
    </>
  );
}
