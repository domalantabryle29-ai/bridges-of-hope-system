import { useEffect, useState } from 'react';
import { collection, deleteField, doc, getDoc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { buildMilestones } from './timeline';
import { today } from './dates';
import { placeText } from './dorms';
import {
  residentTracks,
  type ProgramRecord,
  type ProgramSnapshot,
  type Resident,
  type Track,
  type Bunk,
} from '../types';

export const currentProgramNo = (r: Pick<Resident, 'programNo'>) => r.programNo ?? 1;

export const ordinal = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

export const emptyProgram = (no: number, startDate: string): ProgramRecord => ({
  no,
  startDate,
  requirementSet: '',
  requirements: {},
  intakeStatus: 'none',
  intake: {},
});

/** Live list of a resident's program records (1st program, 2nd program...). */
export function usePrograms(residentId: string | undefined, enabled: boolean) {
  const [programs, setPrograms] = useState<ProgramRecord[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!residentId || !enabled) {
      setPrograms([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return onSnapshot(
      collection(db, 'residents', residentId, 'programs'),
      (snap) => {
        setPrograms(snap.docs.map((d) => d.data() as ProgramRecord).sort((a, b) => a.no - b.no));
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );
  }, [residentId, enabled]);

  return { programs, loading, error };
}

const ensured = new Set<string>();

/**
 * Creates the record for a program only if it does not exist yet (older residents, first open).
 * It never touches an existing record: writing the empty defaults again would wipe saved data.
 */
export async function ensureProgram(residentId: string, no: number, startDate: string) {
  const key = `${residentId}/${no}`;
  if (ensured.has(key)) return;
  const ref = doc(db, 'residents', residentId, 'programs', String(no));
  if (!(await getDoc(ref)).exists()) await setDoc(ref, emptyProgram(no, startDate));
  ensured.add(key);
}

/** Saves part of a program record. Nested maps (such as `requirements`) are merged, not replaced. */
export async function saveProgram(residentId: string, no: number, patch: Record<string, unknown>) {
  await setDoc(doc(db, 'residents', residentId, 'programs', String(no)), { no, ...patch }, { merge: true });
}

export interface NextProgramInput {
  startDate: string;
  outcome: string;
  tracks: Track[];
  concerns: string[];
  addiction: string;
  caseholderId: string;
  place: { room: string; bunk: Bunk | ''; dormId: string; bedId: string; bedLabel: string };
  /** Staff member doing this, for the bed history. */
  by: string;
}

/**
 * Relapse or re-entry: close the current program (keeping a copy of its details) and open a new one.
 * The name, photo, birth date and contact persons stay. The Admin, Medical and Program details start clean.
 */
export async function startNextProgram(resident: Resident, input: NextProgramInput): Promise<number> {
  const prev = currentProgramNo(resident);
  const next = prev + 1;
  const snapshot: ProgramSnapshot = {
    // Older records only: keep unmoved text with the program it belongs to.
    ...(resident.admin ? { admin: resident.admin } : {}),
    ...(resident.medical ? { medical: resident.medical } : {}),
    program: resident.program,
    milestones: resident.milestones,
    admissionDate: resident.admissionDate,
    room: resident.room,
    bunk: resident.bunk ?? '',
    bedLabel: resident.bedLabel ?? '',
    caseholderId: resident.caseholderId,
    track: resident.track,
    tracks: residentTracks(resident),
    concerns: resident.concerns ?? [],
    addiction: resident.addiction,
  };
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'residents', resident.id, 'programs', String(prev)),
    { no: prev, endDate: today(), outcome: input.outcome, snapshot },
    { merge: true },
  );
  batch.set(doc(db, 'residents', resident.id, 'programs', String(next)), {
    no: next,
    startDate: input.startDate,
    requirementSet: '',
    requirements: {},
    intakeStatus: 'none',
    intake: {},
  });
  const track = input.tracks[0] ?? resident.track;
  batch.update(doc(db, 'residents', resident.id), {
    programNo: next,
    admissionDate: input.startDate,
    status: 'active',
    track,
    tracks: input.tracks.length ? input.tracks : [track],
    concerns: input.concerns,
    addiction: input.addiction,
    caseholderId: input.caseholderId,
    ...input.place,
    redFlag: false,
    redFlagNote: '',
    ...(resident.admin ? { admin: deleteField() } : {}),
    ...(resident.medical ? { medical: deleteField() } : {}),
    program: { behavior: '', incidents: '', dayPass: 'none' },
    milestones: buildMilestones(track, input.startDate),
  });
  batch.set(doc(collection(db, 'bedMoves')), {
    residentId: resident.id,
    residentName: resident.fullName,
    from: placeText(resident) || 'No bed',
    to: placeText(input.place) || 'No bed',
    date: input.startDate,
    reason: `Started ${ordinal(next)} program`,
    by: input.by,
    at: new Date().toISOString(),
  });
  await batch.commit();
  return next;
}

/** Shows an ended program's saved details in place of the current ones. */
export function viewOfProgram(resident: Resident, record: ProgramRecord | undefined, viewNo: number): Resident {
  if (viewNo === currentProgramNo(resident) || !record?.snapshot) return resident;
  const s = record.snapshot;
  return {
    ...resident,
    admin: s.admin,
    medical: s.medical,
    program: s.program,
    milestones: s.milestones,
    admissionDate: s.admissionDate,
    room: s.room,
    bunk: s.bunk,
    bedLabel: s.bedLabel ?? '',
    caseholderId: s.caseholderId,
    track: s.track,
    tracks: s.tracks,
    concerns: s.concerns,
    addiction: s.addiction,
    status: 'discharged',
  };
}
