import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, setLogLevel } from 'firebase/firestore';
import { connectStorageEmulator, getStorage } from 'firebase/storage';

// Values pasted into GitHub secrets can pick up a stray space or line break; clean every one of them.
const env = (value: string | undefined) => (value ?? '').replace(/\s+/g, '');

const usingEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';
// The emulator keeps a separate database per project ID, and `npm run emulators` runs as "demo-bridges-of-hope".
// So in emulator mode we always use that ID, even if the real project values are in .env.
const EMULATOR_PROJECT = 'demo-bridges-of-hope';

const app = initializeApp({
  apiKey: env(import.meta.env.VITE_FIREBASE_API_KEY) || 'demo-key',
  authDomain: env(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) || undefined,
  projectId: usingEmulator ? EMULATOR_PROJECT : env(import.meta.env.VITE_FIREBASE_PROJECT_ID) || EMULATOR_PROJECT,
  storageBucket: env(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) || undefined,
  messagingSenderId: env(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) || undefined,
  appId: env(import.meta.env.VITE_FIREBASE_APP_ID) || undefined,
});

// Troubleshooting switch: open the site with ?fsdebug=1 on the end to print detailed database messages in the console.
if (new URLSearchParams(window.location.search).has('fsdebug')) setLogLevel('debug');

export const auth = getAuth(app);
// Long polling instead of the default live stream: some networks and browsers cut the stream off,
// which made the live site report "no profile" even though the data was there.
export const db = initializeFirestore(app, { experimentalForceLongPolling: true });

export { usingEmulator };

// File storage. Free on the local emulator. On the real project it needs the paid Blaze plan,
// so it stays off until VITE_STORAGE_ENABLED=true is set at build time.
export const storageEnabled = usingEmulator || env(import.meta.env.VITE_STORAGE_ENABLED) === 'true';
const projectId = usingEmulator ? EMULATOR_PROJECT : env(import.meta.env.VITE_FIREBASE_PROJECT_ID) || EMULATOR_PROJECT;
export const storage = getStorage(app, `gs://${env(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) || `${projectId}.appspot.com`}`);

if (usingEmulator) {
  // Use whatever address the page was opened from: "localhost" on your computer, or your computer's
  // network address (like 192.168.x.x) on a phone or iPad, so the emulator is reachable from both.
  const emulatorHost = window.location.hostname || '127.0.0.1';
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
  connectStorageEmulator(storage, emulatorHost, 9199);
}
