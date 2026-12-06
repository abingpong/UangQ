import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ACCENT_PRESETS,
  DEFAULT_ACCENT_HEX,
  THEME_STYLE_OPTIONS,
  normalizeHexColor,
  normalizeThemeStyle,
  resolveThemeColors,
} from '../lib/themeStyles';
import type { ThemeColors, ThemeMode, ThemeStyle } from '../lib/themeStyles';

/** "terang" is the day mode; "gelap" is the night mode. */
export type ThemeType = ThemeMode;
export type { ThemeColors, ThemeMode, ThemeStyle };
export { ACCENT_PRESETS, DEFAULT_ACCENT_HEX, THEME_STYLE_OPTIONS, normalizeHexColor };

/** Wallet identity colours, constant across themes and screens. */
export const WALLET_COLORS = ['#5B47E0', '#0E9F6E', '#E8730C', '#0284C7', '#DB2777', '#7C3AED'] as const;

export function walletColor(index: number) {
  return WALLET_COLORS[((index % WALLET_COLORS.length) + WALLET_COLORS.length) % WALLET_COLORS.length];
}

/** Two-letter code for a wallet. */
export function walletCode(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const code = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2);
  return code.toUpperCase();
}

export const themeOptions: { value: ThemeType; label: string; swatch: string }[] = [
  { value: 'terang', label: 'Terang', swatch: resolveThemeColors('terang', 'default').accent },
  { value: 'gelap', label: 'Gelap', swatch: resolveThemeColors('gelap', 'default').bgCard },
];

// Themes saved by earlier versions map onto the new set.
const LEGACY: Record<string, ThemeType> = {
  light: 'terang',
  merah: 'terang',
  biru: 'terang',
  hijau: 'terang',
  ungu: 'terang',
  ocean: 'terang',
  forest: 'terang',
  dark: 'gelap',
  malam: 'gelap',
};

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

function normalizeMode(stored: string | null | undefined): ThemeType | null {
  if (!stored) return null;
  if (stored === 'terang' || stored === 'gelap') return stored;
  return LEGACY[stored] ?? null;
}

function readInitialWebStorage(key: string): string | null {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

interface ThemeContextType {
  theme: ThemeType;
  themeStyle: ThemeStyle;
  themeAccent: string;
  colors: ThemeColors;
  setTheme: (theme: ThemeType) => Promise<void>;
  setThemeStyle: (style: ThemeStyle) => Promise<void>;
  setThemeAccent: (hex: string) => Promise<void>;
  resetThemeAccent: () => Promise<void>;
  /** "Rp25.000" */
  formatCurrency: (amount: number) => string;
  /** "25.000", for layouts that set "Rp" separately */
  formatNumber: (amount: number) => string;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [theme, setThemeState] = useState<ThemeType>(() => normalizeMode(readInitialWebStorage('app_theme')) ?? 'terang');
  const [themeStyle, setThemeStyleState] = useState<ThemeStyle>(() => normalizeThemeStyle(readInitialWebStorage('app_theme_style')));
  const [themeAccent, setThemeAccentState] = useState<string>(() => normalizeHexColor(readInitialWebStorage('app_theme_accent')) ?? DEFAULT_ACCENT_HEX);
  const [isLoaded, setIsLoaded] = useState(() => Platform.OS === 'web');

  useEffect(() => {
    if (Platform.OS === 'web') return;
    Promise.all([
      AsyncStorage.getItem('app_theme'),
      AsyncStorage.getItem('app_theme_style'),
      AsyncStorage.getItem('app_theme_accent'),
    ])
      .then(([storedMode, storedStyle, storedAccent]) => {
        const mode = normalizeMode(storedMode);
        if (mode) setThemeState(mode);
        if (storedStyle) setThemeStyleState(normalizeThemeStyle(storedStyle));
        const normalizedHex = normalizeHexColor(storedAccent);
        if (normalizedHex) setThemeAccentState(normalizedHex);
      })
      .catch(() => {})
      .finally(() => setIsLoaded(true));
  }, []);

  const setTheme = useCallback(async (newTheme: ThemeType) => {
    setThemeState(newTheme);
    await AsyncStorage.setItem('app_theme', newTheme);
  }, []);

  const setThemeStyle = useCallback(async (newStyle: ThemeStyle) => {
    setThemeStyleState(newStyle);
    await AsyncStorage.setItem('app_theme_style', newStyle);
  }, []);

  const setThemeAccent = useCallback(async (hex: string) => {
    const clean = normalizeHexColor(hex);
    if (!clean) return;
    setThemeAccentState(clean);
    await AsyncStorage.setItem('app_theme_accent', clean);
  }, []);

  const resetThemeAccent = useCallback(async () => {
    setThemeAccentState(DEFAULT_ACCENT_HEX);
    await AsyncStorage.removeItem('app_theme_accent');
  }, []);

  const colors = useMemo(() => resolveThemeColors(theme, themeStyle, themeAccent), [theme, themeStyle, themeAccent]);

  const value = useMemo<ThemeContextType>(() => ({
    theme,
    themeStyle,
    themeAccent,
    colors,
    setTheme,
    setThemeStyle,
    setThemeAccent,
    resetThemeAccent,
    formatCurrency: rupiah.format,
    formatNumber: plain.format,
  }), [theme, themeStyle, themeAccent, colors, setTheme, setThemeStyle, setThemeAccent, resetThemeAccent]);

  if (!isLoaded) return null;

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};
