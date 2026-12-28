import { addDoc, collection } from 'firebase/firestore';
import { db } from '../firebase';
import type { StaffUser } from '../types';

// Feature 12: every important action is written to the "activity" collection.
export async function logActivity(user: StaffUser, action: string, target: string): Promise<void> {
  try {
    await addDoc(collection(db, 'activity'), {
      at: new Date().toISOString(),
      uid: user.uid,
      name: user.name,
      role: user.role,
      action,
      target,
    });
  } catch (err) {
    console.warn('Could not write activity log', err);
  }
}
