import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

/**
 * A live settings document that administrators can edit. Until one is saved, the defaults in the code are used,
 * and any key missing from the saved document also falls back to its default.
 */
export function useSetting<T extends object>(name: string, defaults: T, enabled = true) {
  const [value, setValue] = useState<T>(defaults);
  const [loading, setLoading] = useState(enabled);
  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    return onSnapshot(
      doc(db, 'settings', name),
      (snap) => {
        setValue(snap.exists() ? { ...defaults, ...(snap.data() as Partial<T>) } : defaults);
        setLoading(false);
      },
      () => setLoading(false),
    );
    // `defaults` is always a module constant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, enabled]);
  return { value, loading };
}

export const saveSetting = (name: string, value: object) => setDoc(doc(db, 'settings', name), value, { merge: true });
