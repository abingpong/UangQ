import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { GoogleAuthProvider, getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut as firebaseSignOut } from 'firebase/auth';
import type { User as FirebaseUser } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { invalidateFinanceCache } from '../lib/financeData';
import { ensureProfile, fetchProfile } from '../lib/profile';
import type { Profile } from '../lib/profile';

export interface AppUser {
  id: string;
  email: string | null;
  displayName: string | null;
  /** Signed up with email and password (Google-only accounts have no password to change). */
  passwordSignIn: boolean;
}

type AuthProps = {
  user: AppUser | null;
  /** The signed-in person's profile document; null while loading or when it could not be read. */
  profile: Profile | null;
  initialized: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Google sign-in runs in the browser, so it is offered on the web build (the installed web app included). */
  googleAvailable: boolean;
  signInWithGoogle: () => Promise<void>;
  /** Why the last Google redirect sign-in failed, for the login screen to show once the page is back. */
  googleRedirectError: unknown;
};

/**
 * Popups are unreliable in an installed web app and on phone browsers, so there Google sign-in leaves the
 * page and comes back. That return trip only works when the app is served from the Firebase auth domain
 * itself (Firebase Hosting); anywhere else (localhost, other hosts) the popup is the one that works.
 */
function prefersGoogleRedirect() {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !auth) return false;
  if (window.location.hostname !== auth.config.authDomain) return false;
  const installed = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return installed || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

const toUser = (user: FirebaseUser): AppUser => ({
  id: user.uid,
  email: user.email,
  displayName: user.displayName,
  passwordSignIn: user.providerData.some((provider) => provider.providerId === 'password'),
});

export const AuthContext = createContext<AuthProps>({
  user: null,
  profile: null,
  initialized: false,
  refreshProfile: async () => {},
  signOut: async () => {},
  googleAvailable: false,
  signInWithGoogle: async () => {},
  googleRedirectError: null,
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<AppUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [initialized, setInitialized] = useState(!auth);
  const [googleRedirectError, setGoogleRedirectError] = useState<unknown>(null);

  // User and profile change together, so the navigator never sees a signed-in user without a profile.
  const loadSession = useCallback(async (next: AppUser | null) => {
    let nextProfile: Profile | null = null;
    if (next) {
      try {
        nextProfile = await fetchProfile(next.id) ?? { name: next.displayName, setupDone: false };
      } catch {
        // Offline at launch: treat the account as set up so the person can still reach their data.
        nextProfile = { name: next.displayName, setupDone: true };
      }
    }
    setUser(next);
    setProfile(nextProfile);
  }, []);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, (firebaseUser) => {
      void loadSession(firebaseUser ? toUser(firebaseUser) : null).finally(() => setInitialized(true));
    });
  }, [loadSession]);

  // Back from a Google redirect: make sure the account has a profile, then reload it.
  useEffect(() => {
    if (!auth || Platform.OS !== 'web') return;
    getRedirectResult(auth).then(async (result) => {
      if (!result) return;
      await ensureProfile(result.user.uid, result.user.email, result.user.displayName);
      await loadSession(toUser(result.user));
    }).catch(setGoogleRedirectError);
  }, [loadSession]);

  // Reads the live Firebase user, so a screen that captured this before sign-in still refreshes the right account.
  const refreshProfile = useCallback(
    () => loadSession(auth?.currentUser ? toUser(auth.currentUser) : null),
    [loadSession],
  );

  const signOut = useCallback(async () => {
    invalidateFinanceCache();
    if (auth) await firebaseSignOut(auth);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!auth || Platform.OS !== 'web') throw new Error('Masuk dengan Google hanya tersedia di versi web.');
    setGoogleRedirectError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    if (prefersGoogleRedirect()) {
      await signInWithRedirect(auth, provider); // The page leaves here; the effect above finishes on return.
      return;
    }
    const result = await signInWithPopup(auth, provider);
    await ensureProfile(result.user.uid, result.user.email, result.user.displayName);
    await refreshProfile();
  }, [refreshProfile]);

  const value = useMemo<AuthProps>(() => ({
    user,
    profile,
    initialized,
    refreshProfile,
    signOut,
    googleAvailable: Platform.OS === 'web',
    signInWithGoogle,
    googleRedirectError,
  }), [user, profile, initialized, refreshProfile, signOut, signInWithGoogle, googleRedirectError]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
