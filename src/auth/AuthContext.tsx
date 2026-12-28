import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { StaffUser } from '../types';

interface AuthState {
  user: User | null;
  profile: StaffUser | null;
  /** Set when reading the staff profile failed (for example "permission-denied"). */
  profileError: string | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState>({
  user: null,
  profile: null,
  profileError: null,
  loading: true,
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<StaffUser | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    const unsubAuth = onAuthStateChanged(auth, (u) => {
      unsubProfile?.();
      setUser(u);
      setProfileError(null);
      if (!u) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      unsubProfile = onSnapshot(
        doc(db, 'users', u.uid),
        (snap) => {
          // An empty answer that came from the local cache (not the server) means the database could not be reached.
          if (!snap.exists() && snap.metadata.fromCache) {
            console.warn('Could not reach the database; got an empty cached answer instead.');
            setProfileError('cannot-reach-database');
          } else {
            setProfileError(null);
          }
          setProfile(snap.exists() ? ({ ...(snap.data() as StaffUser), uid: u.uid }) : null);
          setLoading(false);
        },
        (err) => {
          console.error('Could not read the staff profile:', err);
          setProfileError((err as { code?: string }).code || String(err));
          setProfile(null);
          setLoading(false);
        },
      );
    });
    return () => {
      unsubProfile?.();
      unsubAuth();
    };
  }, []);

  const logout = () => signOut(auth);

  return <Ctx.Provider value={{ user, profile, profileError, loading, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
