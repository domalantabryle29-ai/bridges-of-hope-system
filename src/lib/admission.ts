import { countItems, getSet, itemId } from './requirements';
import type { ProgramRecord, Resident } from '../types';

export type AdmissionStepKey = 'basics' | 'contacts' | 'requirements' | 'intake';

export interface AdmissionProgress {
  basics: boolean;
  contacts: boolean;
  requirements: boolean;
  intake: boolean;
  doneCount: number;
  total: number;
  /** Requirement items received / total, when a set is chosen. */
  received: number;
  required: number;
}

/** True when the resident's admission photo counts as the patient's "recent photo". */
export const photoCounts = (resident: Pick<Resident, 'photo'>) => !!resident.photo;

export function receivedCount(resident: Resident, program?: ProgramRecord) {
  const set = program ? getSet(program.requirementSet) : undefined;
  if (!set || !program) return { received: 0, required: 0 };
  let received = 0;
  for (const person of set.people) {
    for (const kind of person.items) {
      const entry = program.requirements?.[itemId(person.id, kind)];
      const photoAuto = person.id === 'patient' && kind === 'recentPhoto' && photoCounts(resident);
      if (entry?.received || photoAuto) received += 1;
    }
  }
  return { received, required: countItems(set) };
}

export function admissionProgress(resident: Resident, program?: ProgramRecord): AdmissionProgress {
  const people = resident.contactPersons ?? [];
  const contacts = people.some((p) => p.name.trim() && p.phone.trim()) || !!(resident.admin?.guardian && resident.admin?.contact);
  const { received, required } = receivedCount(resident, program);
  const requirements = required > 0 && received === required;
  const intake = program?.intakeStatus === 'complete';
  const flags = [true, contacts, requirements, intake];
  return {
    basics: true,
    contacts,
    requirements,
    intake,
    doneCount: flags.filter(Boolean).length,
    total: flags.length,
    received,
    required,
  };
}
