import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useAuth } from './AuthContext';
import {
  authenticateBiometric,
  getBiometricAvailability,
  type BiometricAuthResult,
  type BiometricKind,
} from '../lib/biometrics';
import { isValidPin, pinLockoutMs, shouldRelock } from '../lib/moneyTools';

type UnlockResult = 'ok' | 'wrong' | 'locked';

export interface BiometricPromptCopy {
  promptMessage: string;
  cancelLabel: string;
  fallbackLabel: string;
}

interface PinLockValue {
  /** True once the stored PIN (if any) has been read for the signed-in person. */
  ready: boolean;
  enabled: boolean;
  locked: boolean;
  /** Milliseconds until another attempt is allowed after too many mistakes; 0 when free to try. */
  waitMs: number;
  biometricAvailable: boolean;
  biometricKind: BiometricKind;
  biometricEnabled: boolean;
  setPin: (pin: string) => Promise<void>;
  /** Checks a PIN without unlocking, e.g. before turning the lock off. */
  verifyPin: (pin: string) => Promise<boolean>;
  disablePin: () => Promise<void>;
  unlock: (pin: string) => Promise<UnlockResult>;
  setBiometricEnabled: (next: boolean, prompt: BiometricPromptCopy) => Promise<boolean>;
  unlockWithBiometric: (prompt: BiometricPromptCopy) => Promise<BiometricAuthResult>;
  /** Forgot the PIN: wipes it from this device; the caller then signs out. */
  forgetPin: () => Promise<void>;
}

const noop = async () => {};
const PinLockContext = createContext<PinLockValue>({
  ready: true, enabled: false, locked: false, waitMs: 0,
  biometricAvailable: false, biometricKind: 'biometric', biometricEnabled: false,
  setPin: noop, verifyPin: async () => false, disablePin: noop, unlock: async () => 'ok',
  setBiometricEnabled: async () => false, unlockWithBiometric: async () => 'failed', forgetPin: noop,
});

export const usePinLock = () => useContext(PinLockContext);

const storageKey = (uid: string) => `uangq_pin_v1:${uid}`;
const biometricKey = (uid: string) => `uangq_biometric_v1:${uid}`;

interface StoredPin {
  salt: string;
  hash: string;
  version?: 1 | 2;
  kdf?: 'pbkdf2' | 'iter-sha256';
  iterations?: number;
}

const PIN_PBKDF2_ITERATIONS = 100_000;
const PIN_SHA_ITERATIONS = 2_000;

function timingSafeEqualHex(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function derivePinHash(
  pin: string,
  salt: string,
  version: 1 | 2 = 2,
  kdf?: 'pbkdf2' | 'iter-sha256',
  iterations?: number,
): Promise<{ hash: string; version: 1 | 2; kdf?: 'pbkdf2' | 'iter-sha256'; iterations?: number }> {
  if (version === 1) {
    const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
    return { hash, version: 1 };
  }
  const subtle = typeof globalThis !== 'undefined' ? globalThis.crypto?.subtle : undefined;
  if (subtle && (kdf === 'pbkdf2' || !kdf)) {
    const rounds = iterations ?? PIN_PBKDF2_ITERATIONS;
    const enc = new TextEncoder();
    const keyMaterial = await subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits(
      { name: 'PBKDF2', salt: enc.encode(salt), iterations: rounds, hash: 'SHA-256' },
      keyMaterial,
      256,
    );
    const hash = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
    return { hash, version: 2, kdf: 'pbkdf2', iterations: rounds };
  }
  const rounds = iterations ?? PIN_SHA_ITERATIONS;
  let digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `uangq-pin-v2:${salt}:${pin}`);
  for (let i = 1; i < rounds; i += 1) {
    digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${digest}:${salt}:${i}`);
  }
  return { hash: digest, version: 2, kdf: 'iter-sha256', iterations: rounds };
}

const randomSalt = () => Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0')).join('');

export function PinLockProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [stored, setStored] = useState<StoredPin | null>(null);
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricKind, setBiometricKind] = useState<BiometricKind>('biometric');
  const [biometricEnabled, setBiometricEnabledState] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const failed = useRef(0);
  const leftAt = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    failed.current = 0;
    setWaitUntil(0);
    if (!userId) {
      setStored(null);
      setLocked(false);
      setBiometricEnabledState(false);
      setReady(true);
      return;
    }
    setReady(false);
    Promise.all([
      AsyncStorage.getItem(storageKey(userId)),
      AsyncStorage.getItem(biometricKey(userId)),
      getBiometricAvailability(),
    ]).then(([raw, bioRaw, bioInfo]) => {
      if (!active) return;
      let parsed: StoredPin | null = null;
      try {
        const value = raw ? JSON.parse(raw) : null;
        if (
          value &&
          typeof value.salt === 'string' &&
          typeof value.hash === 'string' &&
          (value.version === undefined || value.version === 1 || value.version === 2)
        ) {
          parsed = value;
        }
      } catch {
        parsed = null;
      }
      setBiometricAvailable(bioInfo.available);
      setBiometricKind(bioInfo.kind);
      setBiometricEnabledState(parsed !== null && bioRaw === '1');
      setStored(parsed);
      setLocked(parsed !== null); // A saved PIN means the app opens locked.
      setReady(true);
    }).catch(() => {
      if (!active) return;
      setBiometricAvailable(false);
      setBiometricKind('biometric');
      setBiometricEnabledState(false);
      setStored(null);
      setLocked(false);
      setReady(true);
    });
    return () => { active = false; };
  }, [userId]);

  // Lock again when the app returns after being away longer than the grace period.
  useEffect(() => {
    if (!stored) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        leftAt.current = Date.now();
      } else if (state === 'active') {
        if (shouldRelock(leftAt.current, Date.now())) setLocked(true);
        leftAt.current = null;
      }
    });
    return () => subscription.remove();
  }, [stored]);

  // Ticks only while a lockout countdown is running.
  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= waitUntil) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [waitUntil]);

  const verifyPin = useCallback(async (pin: string) => {
    if (!stored || !isValidPin(pin)) return false;
    const version: 1 | 2 = stored.version === 2 ? 2 : 1;
    const derived = await derivePinHash(pin, stored.salt, version, stored.kdf, stored.iterations);
    const matched = timingSafeEqualHex(derived.hash, stored.hash);
    if (matched && version === 1 && userId) {
      const upgradedSalt = randomSalt();
      const upgraded = await derivePinHash(pin, upgradedSalt, 2);
      const next: StoredPin = { salt: upgradedSalt, ...upgraded };
      AsyncStorage.setItem(storageKey(userId), JSON.stringify(next)).catch(() => {});
      setStored(next);
    }
    return matched;
  }, [stored, userId]);

  const setPin = useCallback(async (pin: string) => {
    if (!userId || !isValidPin(pin)) throw new Error('PIN harus 6 angka.');
    const salt = randomSalt();
    const derived = await derivePinHash(pin, salt, 2);
    const next: StoredPin = { salt, ...derived };
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
    setStored(next);
    setLocked(false);
  }, [userId]);

  const disablePin = useCallback(async () => {
    if (!userId) return;
    await Promise.all([
      AsyncStorage.removeItem(storageKey(userId)),
      AsyncStorage.removeItem(biometricKey(userId)),
    ]);
    setStored(null);
    setBiometricEnabledState(false);
    setLocked(false);
  }, [userId]);

  const setBiometricEnabled = useCallback(async (next: boolean, prompt: BiometricPromptCopy) => {
    if (!userId || !stored || !biometricAvailable) return false;
    if (next) {
      const result = await authenticateBiometric(prompt);
      if (result !== 'ok') return false;
      await AsyncStorage.setItem(biometricKey(userId), '1');
      setBiometricEnabledState(true);
      return true;
    }
    await AsyncStorage.removeItem(biometricKey(userId));
    setBiometricEnabledState(false);
    return true;
  }, [userId, stored, biometricAvailable]);

  const unlockWithBiometric = useCallback(async (prompt: BiometricPromptCopy): Promise<BiometricAuthResult> => {
    if (!stored || !biometricAvailable || !biometricEnabled) return 'failed';
    const result = await authenticateBiometric(prompt);
    if (result === 'ok') {
      failed.current = 0;
      leftAt.current = null;
      setWaitUntil(0);
      setLocked(false);
      return 'ok';
    }
    return result;
  }, [stored, biometricAvailable, biometricEnabled]);

  const unlock = useCallback(async (pin: string): Promise<UnlockResult> => {
    if (Date.now() < waitUntil) return 'locked';
    if (await verifyPin(pin)) {
      failed.current = 0;
      setLocked(false);
      return 'ok';
    }
    failed.current += 1;
    const delay = pinLockoutMs(failed.current);
    if (delay > 0) {
      setWaitUntil(Date.now() + delay);
      setNow(Date.now());
    }
    return 'wrong';
  }, [verifyPin, waitUntil]);

  const value = useMemo<PinLockValue>(() => ({
    ready,
    enabled: stored !== null,
    locked: stored !== null && locked,
    waitMs: Math.max(0, waitUntil - now),
    biometricAvailable,
    biometricKind,
    biometricEnabled: stored !== null && biometricEnabled,
    setPin,
    verifyPin,
    disablePin,
    unlock,
    setBiometricEnabled,
    unlockWithBiometric,
    forgetPin: disablePin,
  }), [
    ready, stored, locked, waitUntil, now,
    biometricAvailable, biometricKind, biometricEnabled,
    setPin, verifyPin, disablePin, unlock, setBiometricEnabled, unlockWithBiometric,
  ]);

  return <PinLockContext.Provider value={value}>{children}</PinLockContext.Provider>;
}
