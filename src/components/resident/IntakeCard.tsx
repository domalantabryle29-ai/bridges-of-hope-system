import { Link } from 'react-router-dom';
import { ClipboardList, Printer } from 'lucide-react';
import { Badge } from '../ui';
import { formatDate } from '../../lib/dates';
import type { ProgramRecord, Resident } from '../../types';

interface Props {
  resident: Resident;
  program: ProgramRecord | undefined;
  programNo: number;
  canEdit: boolean;
  canView: boolean;
}

/** Status of the intake interview form, with buttons to fill it in or print it. */
export default function IntakeCard({ resident, program, programNo, canEdit, canView }: Props) {
  const status = program?.intakeStatus ?? 'none';
  const q = `?program=${programNo}`;
  return (
    <div className="card">
      <div className="card-head">
        <h2 className="card-title">Intake interview form</h2>
        {status === 'complete' ? (
          <Badge tone="success">Complete</Badge>
        ) : status === 'draft' ? (
          <Badge tone="warning">Draft saved</Badge>
        ) : (
          <Badge tone="neutral">Not started</Badge>
        )}
      </div>
      <p className="muted small-text">
        The nurse on duty fills this in at admission: personal information, medical and family history, legal and drug
        history, mental status and physical assessment.
      </p>
      {program?.intakeUpdatedAt && (
        <p className="muted small-text">
          Last saved {formatDate(program.intakeUpdatedAt)}
          {program.intakeUpdatedBy ? ` by ${program.intakeUpdatedBy}` : ''}.
        </p>
      )}
      <div className="card-actions">
        {canEdit && (
          <Link className="btn primary" to={`/residents/${resident.id}/intake${q}`}>
            <ClipboardList size={16} aria-hidden /> {status === 'none' ? 'Start intake interview' : status === 'draft' ? 'Continue the form' : 'Edit the form'}
          </Link>
        )}
        {canView && status !== 'none' && (
          <Link className="btn" to={`/residents/${resident.id}/intake/print${q}`} target="_blank" rel="noopener">
            <Printer size={16} aria-hidden /> View / print
          </Link>
        )}
        {!canEdit && status === 'none' && <span className="muted">Waiting for the nurse to fill this in.</span>}
      </div>
    </div>
  );
}
