import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  LANGUAGE_OPTIONS,
  localeForLanguage,
  normalizeLanguage,
  translate,
} from '../lib/i18n';
import type { LanguageCode, TranslationKey } from '../lib/i18n';

export type { LanguageCode, TranslationKey };
export { LANGUAGE_OPTIONS };

const STORAGE_KEY = 'app_language';

function readInitialWebLanguage(): LanguageCode | null {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeLanguage(raw) : null;
  } catch {
    return null;
  }
}

interface LanguageContextValue {
  language: LanguageCode;
  locale: string;
  setLanguage: (lang: LanguageCode) => Promise<void>;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'id',
  locale: 'id-ID',
  setLanguage: async () => {},
  t: (key, params) => translate('id', key, params),
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(() => readInitialWebLanguage() ?? 'id');

  useEffect(() => {
    if (Platform.OS === 'web') return;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setLanguageState(normalizeLanguage(raw));
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback(async (next: LanguageCode) => {
    setLanguageState(next);
    await AsyncStorage.setItem(STORAGE_KEY, next);
  }, []);

  const locale = useMemo(() => localeForLanguage(language), [language]);
  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>) => translate(language, key, params),
    [language],
  );

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    locale,
    setLanguage,
    t,
  }), [language, locale, setLanguage, t]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
