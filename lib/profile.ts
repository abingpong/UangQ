import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { requireDb } from './firebase';

export interface Profile {
  /** What UangQ calls the person in its greeting. */
  name: string | null;
  /** False right after sign-up, until the person finishes the first-wallet setup. */
  setupDone: boolean;
}

export const MAX_NAME_LENGTH = 40;
export const cleanName = (value: string) => value.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME_LENGTH);

const userRef = (uid: string) => doc(requireDb(), 'users', uid);

export async function fetchProfile(uid: string): Promise<Profile | null> {
  const snapshot = await getDoc(userRef(uid));
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return { name: typeof data.name === 'string' && data.name ? data.name : null, setupDone: data.setupDone !== false };
}

export async function saveProfile(uid: string, email: string | null, patch: Partial<Profile>) {
  const current = await getDoc(userRef(uid));
  const data = current.exists() ? current.data() : null;
  await setDoc(userRef(uid), {
    name: patch.name !== undefined ? patch.name : data?.name ?? null,
    email: email ?? data?.email ?? null,
    setupDone: patch.setupDone ?? data?.setupDone ?? true,
    createdAt: data?.createdAt ?? serverTimestamp(),
  });
}

/** Profile for an account that signed in without one (for example the first Google sign-in). */
export async function ensureProfile(uid: string, email: string | null, name: string | null) {
  const snapshot = await getDoc(userRef(uid));
  if (snapshot.exists()) return;
  await setDoc(userRef(uid), { name, email, setupDone: false, createdAt: serverTimestamp() });
}
