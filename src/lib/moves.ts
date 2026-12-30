import { collection, doc, getDoc, type WriteBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { monthOf, today } from './dates';
import { currentProgramNo } from './programs';
import type { BedMove, MedMonth, ProgramRecord, Resident } from '../types';

/** Adds one line to the permanent move history, as part of a larger save. */
export function addMove(batch: WriteBatch, m: Omit<BedMove, 'id' | 'at'>) {
  batch.set(doc(collection(db, 'bedMoves')), { ...m, at: new Date().toISOString() });
}

/** True when the intake form or this month's medication sheet says the resident takes medicine. */
export async function takesMedicine(r: Resident): Promise<boolean> {
  const no = currentProgramNo(r);
  const [p, m] = await Promise.all([
    getDoc(doc(db, 'residents', r.id, 'programs', String(no))),
    getDoc(doc(db, 'residents', r.id, 'medSheets', `${no}_${monthOf(today())}`)),
  ]);
  const intake = (p.data() as ProgramRecord | undefined)?.intake;
  const none = /^(none|no|n\/?a|wala|-)?\.?$/i;
  return (
    !none.test((intake?.maintenance ?? '').trim()) ||
    Object.values(intake?.conditions ?? {}).some((c) => c.meds) ||
    Object.values((m.data() as MedMonth | undefined)?.rows ?? {}).some((x) => !x.stopped)
  );
}
