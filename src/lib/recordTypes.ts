import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import type { RecordArea, RecordType } from '../types';

const t = (id: string, name: string): RecordType => ({ id, name });

// Starting lists, taken from the facility's Medical and Program folders. An administrator can change them in the app.
export type TypeList = RecordArea | 'steps';
export const DEFAULT_TYPES: Record<TypeList, RecordType[]> = {
  medical: [
    t('ecg', '12 Lead ECG'),
    t('cbc', 'CBC with platelet'),
    t('crea', 'Creatinine, Na, K'),
    t('cxr', 'Chest X-ray (PA view)'),
    t('drugtest', 'Drug test'),
    t('fbs', 'FBS, BUA, HbA1c'),
    t('hbsag', 'HBsAg, VDRL'),
    t('hiv', 'HIV screening'),
    t('lipid', 'Lipid profile'),
    t('medother', 'Other medical record'),
  ],
  program: [
    t('emotional', 'Emotional interview'),
    t('initialintake', 'Initial intake report'),
    t('psychscreen', 'Initial psych screening'),
    t('psychinterview', 'Psychological interview'),
    t('psychtest', 'Psychological test'),
    t('socialcase', 'Social case study'),
    t('progother', 'Other program record'),
  ],
  // The center's usual steps.
  steps: [
    t('s-intake', 'Initial intake of the resident'),
    t('s-family', 'Initial intake of the family member'),
    t('s-education', 'Program education'),
    t('s-seminar', 'Seminar for the family'),
    t('s-emotional', 'Emotional interview'),
    t('s-lab', 'Laboratory'),
    t('s-child', 'Child visitation'),
    t('s-projection', 'Program projection'),
    t('s-dialogue', 'Dialogue'),
    t('s-senior', 'Senior phase'),
    t('s-visit', 'Visitation'),
    t('s-daypass', 'Day pass'),
    t('s-reint', 'Reintegration'),
    t('s-relapse', 'Relapse prevention seminar for the family'),
    t('s-report', 'Monthly report'),
    t('s-complete', 'Completion'),
    t('s-after', 'After care'),
  ],
};

export const AREA_INFO: Record<RecordArea, { title: string; collection: string; empty: string }> = {
  medical: {
    title: 'Medical records',
    collection: 'medicalRecords',
    empty: 'No medical records yet. Add lab results, X-rays and other documents with their dates.',
  },
  program: {
    title: 'Program records',
    collection: 'programRecords',
    empty: 'No program records yet. Add interviews, tests and case studies with their dates.',
  },
};

const typesDoc = () => doc(db, 'settings', 'recordTypes');

/** The record types for both areas. Falls back to the starting lists until an administrator saves changes. */
export function useRecordTypes() {
  const [types, setTypes] = useState<Record<TypeList, RecordType[]>>(DEFAULT_TYPES);
  useEffect(
    () =>
      onSnapshot(
        typesDoc(),
        (snap) => {
          const data = snap.exists() ? (snap.data() as Partial<Record<TypeList, RecordType[]>>) : {};
          setTypes({
            medical: data.medical?.length ? data.medical : DEFAULT_TYPES.medical,
            program: data.program?.length ? data.program : DEFAULT_TYPES.program,
            steps: data.steps?.length ? data.steps : DEFAULT_TYPES.steps,
          });
        },
        () => setTypes(DEFAULT_TYPES),
      ),
    [],
  );
  return types;
}

export async function saveRecordTypes(area: TypeList, list: RecordType[]) {
  await setDoc(typesDoc(), { [area]: list }, { merge: true });
}
