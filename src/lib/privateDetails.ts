import { useEffect, useState } from 'react';
import { deleteField, doc, getDoc, onSnapshot, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import { currentProgramNo } from './programs';
import type { ContactPerson, ProgramRecord, Resident } from '../types';

/**
 * Legal and medical text live in their own documents, one per program, because database rules
 * work per document: everyone who can open a resident can read every field of the main record.
 *   residents/{id}/legalDetails/{programNo}    administrator and caseholder
 *   residents/{id}/medicalDetails/{programNo}  administrator, caseholder (view) and nurse
 */
export type PrivateKind = 'legalDetails' | 'medicalDetails';
type Values = Record<string, string>;

const refOf = (residentId: string, kind: PrivateKind, no: number) => doc(db, 'residents', residentId, kind, String(no));

export function usePrivateDetails(residentId: string, kind: PrivateKind, no: number) {
  const [values, setValues] = useState<Values | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setValues(null);
    return onSnapshot(
      refOf(residentId, kind, no),
      (snap) => setValues(snap.exists() ? (snap.data() as Values) : {}),
      (err) => {
        setError(err.message);
        setValues({});
      },
    );
  }, [residentId, kind, no]);
  return { values, error };
}

export const savePrivateDetails = (residentId: string, kind: PrivateKind, no: number, values: Values) =>
  setDoc(refOf(residentId, kind, no), values, { merge: true });

/** True when a record still keeps this text in the old, less private place. */
export const needsMove = (r: Resident) => r.admin !== undefined || r.medical !== undefined;

const add = (saved: string | undefined, old: string | undefined) => {
  const a = (saved ?? '').trim();
  const b = (old ?? '').trim();
  return !b || a.includes(b) ? a : a ? `${a}\n${b}` : b;
};

/** Moves the text of one older record. Text already saved in the new place is kept. Administrators only. */
export async function movePrivateDetails(r: Resident): Promise<void> {
  const current = currentProgramNo(r);
  const batch = writeBatch(db);
  for (let no = 1; no <= current; no++) {
    const programRef = doc(db, 'residents', r.id, 'programs', String(no));
    const snapshot = no < current ? ((await getDoc(programRef)).data() as ProgramRecord | undefined)?.snapshot : undefined;
    const legal = no === current ? r.admin : snapshot?.admin;
    const medical = no === current ? r.medical : snapshot?.medical;

    if (legal?.legal?.trim()) {
      const saved = (await getDoc(refOf(r.id, 'legalDetails', no))).data() as Values | undefined;
      batch.set(refOf(r.id, 'legalDetails', no), { legal: add(saved?.legal, legal.legal) }, { merge: true });
    }
    if (medical && Object.values(medical).some((x) => x?.trim())) {
      const saved = (await getDoc(refOf(r.id, 'medicalDetails', no))).data() as Values | undefined;
      batch.set(
        refOf(r.id, 'medicalDetails', no),
        {
          illnesses: add(saved?.illnesses, medical.illnesses),
          medicines: add(saved?.medicines, medical.medicines),
          labs: add(saved?.labs, medical.labs),
        },
        { merge: true },
      );
    }
    if (snapshot) batch.update(programRef, { 'snapshot.admin': deleteField(), 'snapshot.medical': deleteField() });
  }
  // The first version kept one guardian here; it becomes a contact person.
  const contact: ContactPerson[] =
    !r.contactPersons?.length && r.admin?.guardian
      ? [{ id: 'c1', name: r.admin.guardian, relationship: 'Guardian', phone: r.admin.contact ?? '', address: '', primary: true }]
      : [];
  batch.update(doc(db, 'residents', r.id), {
    admin: deleteField(),
    medical: deleteField(),
    ...(contact.length ? { contactPersons: contact } : {}),
  });
  await batch.commit();
}
