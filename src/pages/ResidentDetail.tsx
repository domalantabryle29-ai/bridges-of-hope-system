import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ClipboardCheck, Flag, FlagOff, Pencil } from 'lucide-react';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../auth/AuthContext';
import { useCollection } from '../lib/useCollection';
import { canBill, canEditBelongings, canEditCharts, canEditResident, canEditSection, canViewSection } from '../lib/permissions';
import { logActivity, logView } from '../lib/activity';
import { useResident } from '../lib/useResident';
import { placeText } from '../lib/dorms';
import BillingPanel from '../components/billing/BillingPanel';
import MedicationSheet from '../components/medical/MedicationSheet';
import NurseNotes from '../components/medical/NurseNotes';
import VitalSigns from '../components/medical/VitalSigns';
import Belongings from '../components/stock/Belongings';
import { admissionProgress } from '../lib/admission';
import { currentProgramNo, ensureProgram, ordinal, usePrograms, viewOfProgram } from '../lib/programs';
import { daysBetween, formatDate, today } from '../lib/dates';
import { Empty, PageHeader, Spinner } from '../components/ui';
import ResidentForm from '../components/ResidentForm';
import ContactPersons from '../components/resident/ContactPersons';
import RequirementsChecklist from '../components/resident/RequirementsChecklist';
import IntakeCard from '../components/resident/IntakeCard';
import LatestMedical from '../components/resident/LatestMedical';
import ProgramBar from '../components/resident/ProgramBar';
import SectionForm, { sectionNote } from '../components/resident/SectionForm';
import PrivateForm from '../components/resident/PrivateForm';
import Timeline from '../components/resident/Timeline';
import RecordsPanel from '../components/resident/RecordsPanel';
import { TRACK_LABELS, residentTracks, type StaffUser } from '../types';

type Tab = 'overview' | 'admin' | 'medical' | 'program' | 'belongings';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export default function ResidentDetail() {
  const { id } = useParams();
  const { profile } = useAuth();
  const { data: staff } = useCollection<StaffUser>('users');
  const stored = useResident(id);
  // The tab lives in the address, so links from alerts open the right place and Back works.
  const [params, setParams] = useSearchParams();
  const go = (t: Tab, view?: string) => setParams(view ? { tab: t, view } : { tab: t }, { replace: true });
  const [editing, setEditing] = useState(false);
  const [viewNo, setViewNo] = useState<number | null>(null);

  const role = profile?.role;
  // Program records hold the requirements and the intake form: not for house staff.
  const seesPrograms = !!role && (role === 'admin' || role === 'caseholder' || role === 'nurse');
  const { programs, loading: programsLoading } = usePrograms(id, seesPrograms);

  const name = stored?.fullName;
  useEffect(() => {
    if (profile && id && name) void logView(profile, id, name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, name, profile?.uid]);

  const currentNo = stored ? currentProgramNo(stored) : 1;
  const shownNo = viewNo ?? currentNo;
  const program = programs.find((p) => p.no === shownNo);
  const isCurrent = shownNo === currentNo;

  // Residents added before programs existed get their first program record the first time an editor opens them.
  useEffect(() => {
    if (stored && role && (role === 'admin' || role === 'caseholder') && !programsLoading && !programs.some((p) => p.no === currentNo)) {
      void ensureProgram(stored.id, currentNo, stored.admissionDate);
    }
  }, [stored, role, programsLoading, programs, currentNo]);

  const resident = useMemo(() => (stored ? viewOfProgram(stored, program, shownNo) : stored), [stored, program, shownNo]);

  if (!profile || !role) return null;
  if (resident === undefined) return <Spinner />;
  if (resident === null || !stored) return <Empty text="Resident not found, or you do not have access." />;

  const canEdit = canEditResident(role) && isCurrent;
  const caseholder = staff.find((s) => s.uid === resident.caseholderId)?.name ?? 'Unassigned';
  const tracks = residentTracks(resident);
  const progress = admissionProgress(stored, programs.find((p) => p.no === currentNo));

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'overview', label: 'Overview', show: true },
    { key: 'admin', label: 'Admin', show: canViewSection(role, 'admin') },
    { key: 'medical', label: 'Medical', show: canViewSection(role, 'medical') },
    { key: 'program', label: 'Program', show: canViewSection(role, 'program') },
    { key: 'belongings', label: 'Belongings', show: true },
  ];
  const wanted = params.get('tab');
  const tab: Tab = tabs.find((t) => t.show && t.key === wanted)?.key ?? 'overview';
  const view = params.get('view') ?? '';
  const adminView = canBill(role) && view === 'billing' ? 'billing' : 'requirements';
  const medView = ['vitals', 'medication', 'notes', 'records'].includes(view) ? view : 'intake';

  async function toggleFlag() {
    if (!stored || !profile) return;
    const next = !stored.redFlag;
    const note = next ? window.prompt('Why does this resident need attention?', stored.redFlagNote) ?? '' : '';
    await updateDoc(doc(db, 'residents', stored.id), { redFlag: next, redFlagNote: note });
    await logActivity(profile, next ? 'Added red flag' : 'Removed red flag', stored.fullName);
  }

  return (
    <>
      <p>
        <Link to="/residents" className="back-link">
          <ArrowLeft size={16} aria-hidden /> All residents
        </Link>
      </p>

      <div className="profile-head">
        <span className="profile-photo" aria-hidden={!stored.photo}>
          {stored.photo ? <img src={stored.photo} alt={`Photo of ${stored.fullName}`} /> : initials(stored.fullName)}
        </span>
        <div className="profile-title">
          <PageHeader
            title={resident.fullName}
            subtitle={`${tracks.map((t) => TRACK_LABELS[t].split(' (')[0]).join(' + ')} · ${resident.addiction || 'concern not set'}`}
            actions={
              canEditResident(role) &&
              isCurrent && (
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
          {seesPrograms && (
            <ProgramBar
              resident={stored}
              programs={programs}
              viewNo={shownNo}
              onView={(n) => {
                setViewNo(n === currentNo ? null : n);
              }}
              staff={staff}
              canEdit={canEditResident(role)}
            />
          )}
        </div>
      </div>

      {!isCurrent && (
        <div className="notice info" role="status">
          <span>
            You are viewing the <strong>{ordinal(shownNo)} program</strong>
            {program?.endDate ? `, which ended ${formatDate(program.endDate)}` : ''}
            {program?.outcome ? ` (${program.outcome})` : ''}. It can only be viewed.{' '}
            <button className="text-link" onClick={() => setViewNo(null)}>
              Back to the current program
            </button>
          </span>
        </div>
      )}

      {resident.redFlag && isCurrent && (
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
            <button key={t.key} className={tab === t.key ? 'tab active' : 'tab'} aria-current={tab === t.key ? 'page' : undefined} onClick={() => go(t.key)}>
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'overview' && (
        <>
          {isCurrent && canEditResident(role) && progress.doneCount < progress.total && (
            <AdmissionBanner
              residentId={stored.id}
              done={progress.doneCount}
              total={progress.total}
              missing={[!progress.contacts && 'contact person', !progress.requirements && 'requirements', !progress.intake && 'intake interview'].filter((x): x is string => !!x)}
            />
          )}

          <ContactPersons resident={stored} canEdit={canEditResident(role)} />

          <div className="card info-grid">
            <Info label="Status" value={resident.status} />
            <Info label="Admission date" value={formatDate(resident.admissionDate)} />
            <Info
              label="Day in program"
              value={resident.status === 'active' ? String(daysBetween(resident.admissionDate, today()) + 1) : '-'}
            />
            <Info label="Program" value={`${ordinal(shownNo)} program`} />
            <Info label="Dorm and bed" value={placeText(resident) || 'No bed yet'} />
            <Info label="Caseholder" value={caseholder} />
            <Info label="Birth date" value={formatDate(resident.birthDate)} />
            {stored.guardianConsent && <Info label="Guardian consent" value={stored.guardianConsent.name} />}
            {stored.ageException && <Info label="Age exception" value={`Approved by ${stored.ageException.approvedBy}`} />}
            <Info label="Sex" value={resident.sex} />
            <Info
              label="Program steps done"
              value={`${resident.milestones.filter((m) => m.done).length} / ${resident.milestones.length}`}
            />
          </div>

          {canViewSection(role, 'medical') && <LatestMedical residentId={stored.id} programNo={shownNo} program={program} />}
        </>
      )}

      {tab === 'admin' && canBill(role) && (
        <SubTabs
          label="Admin"
          value={adminView}
          onChange={(v) => go('admin', v)}
          items={[
            ['requirements', 'Requirements'],
            ['billing', 'Billing'],
          ]}
        />
      )}
      {tab === 'admin' && adminView === 'billing' && <BillingPanel resident={stored} />}
      {tab === 'admin' && adminView === 'requirements' && (
        <>
          <RequirementsChecklist
            resident={stored}
            program={program}
            programNo={shownNo}
            canEdit={isCurrent && canEditSection(role, 'admin')}
          />
          <PrivateForm
            resident={stored}
            kind="legalDetails"
            programNo={shownNo}
            editable={isCurrent && canEditSection(role, 'admin')}
            note={sectionNote(isCurrent, canEditSection(role, 'admin'))}
            legacy={resident.admin}
            fields={[{ key: 'legal', label: 'Legal issues', multiline: true }]}
          />
        </>
      )}

      {tab === 'medical' && (
        <SubTabs
          label="Medical"
          value={medView}
          onChange={(v) => go('medical', v)}
          items={[
            ['intake', 'Intake'],
            ['vitals', 'Vital signs'],
            ['medication', 'Medication'],
            ['notes', "Nurse's notes"],
            ['records', 'Records'],
          ]}
        />
      )}
      {tab === 'medical' && medView === 'vitals' && (
        <VitalSigns key={shownNo} resident={stored} programNo={shownNo} canEdit={isCurrent && canEditCharts(role)} />
      )}
      {tab === 'medical' && medView === 'medication' && (
        <MedicationSheet key={shownNo} resident={stored} programNo={shownNo} canEdit={isCurrent && canEditCharts(role)} />
      )}
      {tab === 'medical' && medView === 'notes' && <NurseNotes resident={stored} programNo={shownNo} canEdit={isCurrent && canEditCharts(role)} />}
      {tab === 'medical' && medView === 'records' && (
        <RecordsPanel
          resident={stored}
          area="medical"
          programNo={shownNo}
          canEdit={canEditSection(role, 'medical') && role !== 'caseholder'}
          readOnly={!isCurrent}
        />
      )}
      {tab === 'medical' && medView === 'intake' && (
        <>
          <IntakeCard
            resident={stored}
            program={program}
            programNo={shownNo}
            canEdit={canEditSection(role, 'medical')}
            canView={canViewSection(role, 'medical')}
          />
          <PrivateForm
            resident={stored}
            kind="medicalDetails"
            programNo={shownNo}
            editable={isCurrent && canEditSection(role, 'medical')}
            note={sectionNote(isCurrent, canEditSection(role, 'medical'))}
            legacy={resident.medical}
            fields={[
              { key: 'illnesses', label: 'Illnesses / conditions', multiline: true },
              { key: 'medicines', label: 'Medicines', multiline: true },
              { key: 'labs', label: 'Lab tests & drug test results', multiline: true },
            ]}
          />
        </>
      )}

      {tab === 'program' && (
        <>
          <Timeline resident={resident} canEdit={canEdit} />
          <RecordsPanel
            resident={stored}
            area="program"
            programNo={shownNo}
            canEdit={role === 'admin' || role === 'caseholder'}
            readOnly={!isCurrent}
          />
          <SectionForm
            resident={resident}
            section="program"
            readOnly={!isCurrent}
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
        </>
      )}

      {tab === 'belongings' && <Belongings resident={stored} programNo={shownNo} canEdit={isCurrent && canEditBelongings(role)} />}

      {editing && <ResidentForm existing={stored} staff={staff} onClose={() => setEditing(false)} />}
    </>
  );
}

function SubTabs({ label, value, items, onChange }: { label: string; value: string; items: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="view-toggle subtabs" role="group" aria-label={label}>
      {items.map(([k, text]) => (
        <button key={k} className={value === k ? 'on' : undefined} aria-pressed={value === k} onClick={() => onChange(k)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function AdmissionBanner({ residentId, done, total, missing }: { residentId: string; done: number; total: number; missing: string[] }) {
  const navigate = useNavigate();
  return (
    <div className="notice warn admission-banner" role="status">
      <ClipboardCheck size={18} aria-hidden />
      <span>
        <strong>
          Admission: {done} of {total} steps done.
        </strong>{' '}
        Still to finish: {missing.join(', ')}.
      </span>
      <button className="btn small primary" onClick={() => navigate(`/residents/${residentId}/admission`)}>
        Continue admission
      </button>
    </div>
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

