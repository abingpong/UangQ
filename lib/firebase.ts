import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import type { FirebaseOptions } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'firebase/app-check';
import type { AppCheck } from 'firebase/app-check';
import * as firebaseAuth from 'firebase/auth';
import { getAuth, initializeAuth } from 'firebase/auth';
import type { Auth, Persistence } from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { resolveAppCheckConfig } from './appCheckConfig';

/** Web app config from Firebase Console → Project settings → Your apps. These values are public by design; Security Rules protect the data. */
const config: FirebaseOptions = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY?.trim(),
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID?.trim(),
};

export const firebaseConfigured = !!(config.apiKey && config.authDomain && config.projectId && config.appId);

export const app = firebaseConfigured ? (getApps().length ? getApp() : initializeApp(config)) : null;

function createAppCheck(): AppCheck | null {
  if (!app || Platform.OS !== 'web') return null;
  const hostname = typeof window !== 'undefined' ? window.location.hostname : undefined;
  const cfg = resolveAppCheckConfig(
    {
      siteKey: process.env.EXPO_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY,
      provider: process.env.EXPO_PUBLIC_FIREBASE_APP_CHECK_PROVIDER,
      debugToken: process.env.EXPO_PUBLIC_FIREBASE_APP_CHECK_DEBUG_TOKEN,
    },
    hostname,
  );
  if (!cfg.enabled) return null;
  if (cfg.debugToken !== null && typeof globalThis !== 'undefined') {
    (globalThis as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = cfg.debugToken;
  }
  try {
    const provider = cfg.provider === 'enterprise'
      ? new ReCaptchaEnterpriseProvider(cfg.siteKey)
      : new ReCaptchaV3Provider(cfg.siteKey);
    return initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  } catch {
    return null;
  }
}

export const appCheck = createAppCheck();
export const appCheckConfigured = !!appCheck;

// The React Native build of firebase/auth exports this at runtime, but the package's public typings are the web ones.
const { getReactNativePersistence } = firebaseAuth as unknown as { getReactNativePersistence?: (storage: typeof AsyncStorage) => Persistence };

function createAuth(): Auth | null {
  if (!app) return null;
  // The browser keeps the session in IndexedDB on its own; native apps need AsyncStorage, or every launch signs out.
  if (Platform.OS === 'web' || !getReactNativePersistence) return getAuth(app);
  try {
    return initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    return getAuth(app); // Already initialised during a fast refresh.
  }
}

function createDb() {
  if (!app) return null;
  if (Platform.OS !== 'web') return getFirestore(app);
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    });
  } catch {
    return getFirestore(app);
  }
}

export const auth = createAuth();
export const db = createDb();

/** Narrowing helpers for code that only runs once the app is configured (the navigator gates everything else). */
export function requireAuth(): Auth {
  if (!auth) throw new Error('Firebase belum dikonfigurasi.');
  return auth;
}

export function requireDb() {
  if (!db) throw new Error('Firebase belum dikonfigurasi.');
  return db;
}
