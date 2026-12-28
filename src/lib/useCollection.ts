import { useEffect, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  type QueryConstraint,
} from 'firebase/firestore';
import { db } from '../firebase';

// Live-updating list of documents. Each item gets its document id as `id`.
export function useCollection<T>(
  name: string,
  orderField?: string,
  direction: 'asc' | 'desc' = 'asc',
  max?: number,
) {
  const [data, setData] = useState<(T & { id: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const constraints: QueryConstraint[] = [];
    if (orderField) constraints.push(orderBy(orderField, direction));
    if (max) constraints.push(limit(max));
    const q = query(collection(db, name), ...constraints);
    return onSnapshot(
      q,
      (snap) => {
        setData(snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })));
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      },
    );
  }, [name, orderField, direction, max]);

  return { data, loading, error };
}
