import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import type { Resident } from '../types';

/** One live resident document: undefined while loading, null when missing or not allowed. */
export function useResident(id: string | undefined) {
  const [resident, setResident] = useState<Resident | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db, 'residents', id),
      (snap) => setResident(snap.exists() ? { ...(snap.data() as Resident), id: snap.id } : null),
      () => setResident(null),
    );
  }, [id]);
  return resident;
}
