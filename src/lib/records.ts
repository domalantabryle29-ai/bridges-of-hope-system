import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { AREA_INFO } from './recordTypes';
import type { RecordArea, RecordEntry } from '../types';

export const recordsCollection = (residentId: string, area: RecordArea) =>
  collection(db, 'residents', residentId, AREA_INFO[area].collection);

/** Live records of one area for one program, newest date first. */
export function useRecords(residentId: string, area: RecordArea, programNo: number, enabled = true) {
  const [all, setAll] = useState<RecordEntry[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled) {
      setAll([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    return onSnapshot(
      recordsCollection(residentId, area),
      (snap) => {
        setAll(snap.docs.map((d) => ({ ...(d.data() as RecordEntry), id: d.id })));
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );
  }, [residentId, area, enabled]);

  const records = all
    .filter((r) => (r.programNo ?? 1) === programNo)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  return { records, loading, error };
}
