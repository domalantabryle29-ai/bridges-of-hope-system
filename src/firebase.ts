import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, setLogLevel } from 'firebase/firestore';

// Values pasted into GitHub secrets can pick up a stray space or line break; clean every one of them.
const env = (value: string | undefined) => (value ?? '').replace(/\s+/g, '');

const app = initializeApp({
  apiKey: env(import.meta.env.VITE_FIREBASE_API_KEY) || 'demo-key',
  authDomain: env(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) || undefined,
  projectId: env(import.meta.env.VITE_FIREBASE_PROJECT_ID) || 'demo-bridges-of-hope',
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

export const usingEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';

if (usingEmulator) {
  // Use whatever address the page was opened from: "localhost" on your computer, or your computer's
  // network address (like 192.168.x.x) on a phone or iPad, so the emulator is reachable from both.
  const emulatorHost = window.location.hostname || '127.0.0.1';
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
}
