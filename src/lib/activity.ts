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

// Small per-browser memory, so opening a page twice does not fill the log. Falls back to this tab when storage is blocked.
const seen = new Map<string, number>();
const read = (k: string) => {
  try {
    return Number(sessionStorage.getItem(k)) || seen.get(k) || 0;
  } catch {
    return seen.get(k) ?? 0;
  }
};
const write = (k: string, v: number) => {
  seen.set(k, v);
  try {
    sessionStorage.setItem(k, String(v));
  } catch {
    /* storage blocked */
  }
};

const VIEW_GAP = 30 * 60 * 1000;

/** Records who opened a resident's profile, at most once every 30 minutes per person and resident. */
export async function logView(user: StaffUser, residentId: string, residentName: string): Promise<void> {
  const key = `boh-view-${user.uid}-${residentId}`;
  if (Date.now() - read(key) < VIEW_GAP) return;
  write(key, Date.now());
  await logActivity(user, 'Viewed resident', residentName);
}

const SIGN_IN = 'boh-signed-in';
/** Records a sign-in once per browser session. */
export async function logSignIn(user: StaffUser): Promise<void> {
  const key = `${SIGN_IN}-${user.uid}`;
  if (read(key)) return;
  write(key, Date.now());
  await logActivity(user, 'Signed in', user.email);
}
export function forgetSignIn() {
  for (const k of [...seen.keys()].filter((x) => x.startsWith(SIGN_IN))) seen.delete(k);
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(SIGN_IN))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch {
    /* storage blocked */
  }
}
