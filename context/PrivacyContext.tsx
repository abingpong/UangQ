import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { tapLight } from '../lib/haptics';

const HIDE_KEY = 'uangq_privacy_hide';
const HIDE_ON_LAUNCH_KEY = 'uangq_privacy_hide_on_launch';

export const HIDDEN_MASK = '••••••';

function readInitialWebBool(key: string): boolean | null {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return null;
  try {
    const val = localStorage.getItem(key);
    return val === null ? null : val === 'true';
  } catch {
    return null;
  }
}

interface PrivacyContextType {
  showAmounts: boolean;
  hideOnLaunch: boolean;
  hiddenMask: string;
  toggleShowAmounts: () => void;
  setHideAmounts: (hide: boolean) => Promise<void>;
  setHideOnLaunch: (enabled: boolean) => Promise<void>;
}

const PrivacyContext = createContext<PrivacyContextType | undefined>(undefined);

export function PrivacyProvider({ children }: { children: React.ReactNode }) {
  const [hideOnLaunch, setHideOnLaunchState] = useState<boolean>(
    () => readInitialWebBool(HIDE_ON_LAUNCH_KEY) ?? false,
  );
  const [hideAmounts, setHideAmountsState] = useState<boolean>(() => {
    const onLaunch = readInitialWebBool(HIDE_ON_LAUNCH_KEY);
    if (onLaunch) return true;
    return readInitialWebBool(HIDE_KEY) ?? false;
  });

  useEffect(() => {
    if (Platform.OS === 'web') return;
    Promise.all([
      AsyncStorage.getItem(HIDE_ON_LAUNCH_KEY),
      AsyncStorage.getItem(HIDE_KEY),
    ])
      .then(([launchRaw, hideRaw]) => {
        const launch = launchRaw === 'true';
        setHideOnLaunchState(launch);
        if (launch) {
          setHideAmountsState(true);
        } else if (hideRaw !== null) {
          setHideAmountsState(hideRaw === 'true');
        }
      })
      .catch(() => {});
  }, []);

  const setHideAmounts = useCallback(async (hide: boolean) => {
    setHideAmountsState(hide);
    await AsyncStorage.setItem(HIDE_KEY, hide ? 'true' : 'false').catch(() => {});
  }, []);

  const toggleShowAmounts = useCallback(() => {
    tapLight();
    setHideAmountsState((prev) => {
      const next = !prev;
      void AsyncStorage.setItem(HIDE_KEY, next ? 'true' : 'false').catch(() => {});
      return next;
    });
  }, []);

  const setHideOnLaunch = useCallback(async (enabled: boolean) => {
    setHideOnLaunchState(enabled);
    await AsyncStorage.setItem(HIDE_ON_LAUNCH_KEY, enabled ? 'true' : 'false').catch(() => {});
    if (enabled) {
      setHideAmountsState(true);
      await AsyncStorage.setItem(HIDE_KEY, 'true').catch(() => {});
    }
  }, []);

  const value = useMemo<PrivacyContextType>(() => ({
    showAmounts: !hideAmounts,
    hideOnLaunch,
    hiddenMask: HIDDEN_MASK,
    toggleShowAmounts,
    setHideAmounts,
    setHideOnLaunch,
  }), [hideAmounts, hideOnLaunch, toggleShowAmounts, setHideAmounts, setHideOnLaunch]);

  return (
    <PrivacyContext.Provider value={value}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacy(): PrivacyContextType {
  const ctx = useContext(PrivacyContext);
  if (!ctx) throw new Error('usePrivacy must be used within PrivacyProvider');
  return ctx;
}
