import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { useAuth } from './AuthContext';
import { isValidPin, pinLockoutMs, shouldRelock } from '../lib/moneyTools';

type UnlockResult = 'ok' | 'wrong' | 'locked';

interface PinLockValue {
  /** True once the stored PIN (if any) has been read for the signed-in person. */
  ready: boolean;
  enabled: boolean;
  locked: boolean;
  /** Milliseconds until another attempt is allowed after too many mistakes; 0 when free to try. */
  waitMs: number;
  setPin: (pin: string) => Promise<void>;
  /** Checks a PIN without unlocking, e.g. before turning the lock off. */
  verifyPin: (pin: string) => Promise<boolean>;
  disablePin: () => Promise<void>;
  unlock: (pin: string) => Promise<UnlockResult>;
  /** Forgot the PIN: wipes it from this device; the caller then signs out. */
  forgetPin: () => Promise<void>;
}

const noop = async () => {};
const PinLockContext = createContext<PinLockValue>({
  ready: true, enabled: false, locked: false, waitMs: 0,
  setPin: noop, verifyPin: async () => false, disablePin: noop, unlock: async () => 'ok', forgetPin: noop,
});

export const usePinLock = () => useContext(PinLockContext);

const storageKey = (uid: string) => `uangq_pin_v1:${uid}`;

interface StoredPin { salt: string; hash: string }

async function hashPin(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

const randomSalt = () => Array.from(Crypto.getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0')).join('');

export function PinLockProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const [stored, setStored] = useState<StoredPin | null>(null);
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(false);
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
      setReady(true);
      return;
    }
    setReady(false);
    AsyncStorage.getItem(storageKey(userId)).then((raw) => {
      if (!active) return;
      let parsed: StoredPin | null = null;
      try {
        const value = raw ? JSON.parse(raw) : null;
        if (value && typeof value.salt === 'string' && typeof value.hash === 'string') parsed = value;
      } catch {
        parsed = null;
      }
      setStored(parsed);
      setLocked(parsed !== null); // A saved PIN means the app opens locked.
      setReady(true);
    }).catch(() => {
      if (!active) return;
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
    return (await hashPin(pin, stored.salt)) === stored.hash;
  }, [stored]);

  const setPin = useCallback(async (pin: string) => {
    if (!userId || !isValidPin(pin)) throw new Error('PIN harus 6 angka.');
    const salt = randomSalt();
    const next: StoredPin = { salt, hash: await hashPin(pin, salt) };
    await AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
    setStored(next);
    setLocked(false);
  }, [userId]);

  const disablePin = useCallback(async () => {
    if (!userId) return;
    await AsyncStorage.removeItem(storageKey(userId));
    setStored(null);
    setLocked(false);
  }, [userId]);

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
    setPin,
    verifyPin,
    disablePin,
    unlock,
    forgetPin: disablePin,
  }), [ready, stored, locked, waitUntil, now, setPin, verifyPin, disablePin, unlock]);

  return <PinLockContext.Provider value={value}>{children}</PinLockContext.Provider>;
}
