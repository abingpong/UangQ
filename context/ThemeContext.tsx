import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** "terang" is the soft indigo day theme; "gelap" is the night theme. */
export type ThemeType = 'terang' | 'gelap';

export interface ThemeColors {
  bgPrimary: string; // screen ground
  bgCard: string; // raised white surface
  bgInput: string;
  bgTabBar: string;
  bgModal: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string; // primary actions, selection, focus
  accentSoft: string; // tinted fill behind accent icons and selected chips
  /** @deprecated alias of accent kept for older screens */
  purple: string;
  onAccent: string;
  /** Balance card gradient, start to end. */
  gradient: readonly [string, string, string];
  note: string; // solid fallback of the gradient
  noteInk: string; // text on the gradient
  noteSoft: string; // secondary text on the gradient
  green: string; // income
  red: string; // expenses, errors and destructive actions
  border: string; // hairline rules
  shadow: string;
  tabActive: string;
  tabInactive: string;
  greenBg: string;
  redBg: string;
  dark: boolean;
}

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

const THEMES: Record<ThemeType, ThemeColors> = {
  terang: {
    bgPrimary: '#F3F3FA',
    bgCard: '#FFFFFF',
    bgInput: '#F5F5FB',
    bgTabBar: '#FFFFFF',
    bgModal: '#FFFFFF',
    textPrimary: '#16162E',
    textSecondary: '#55556E',
    textMuted: '#6B6B85',
    accent: '#5B47E0',
    accentSoft: '#ECE9FD',
    purple: '#5B47E0',
    onAccent: '#FFFFFF',
    gradient: ['#4F46E5', '#6D4AEB', '#8B5CF6'],
    note: '#5B47E0',
    noteInk: '#FFFFFF',
    noteSoft: '#E2DEFF',
    green: '#14804A',
    red: '#D02F3C',
    border: '#E7E7F1',
    shadow: '#2A2470',
    tabActive: '#5B47E0',
    tabInactive: '#7A7A93',
    greenBg: '#E6F6EC',
    redBg: '#FDECEE',
    dark: false,
  },
  gelap: {
    bgPrimary: '#0F0F1A',
    bgCard: '#1A1A2B',
    bgInput: '#232338',
    bgTabBar: '#17172A',
    bgModal: '#1F1F33',
    textPrimary: '#F2F2FA',
    textSecondary: '#B7B7CE',
    textMuted: '#9C9CB8',
    accent: '#9A8CFF',
    accentSoft: '#2A2650',
    purple: '#9A8CFF',
    onAccent: '#14102E',
    gradient: ['#3730A3', '#5B35C8', '#7C3AED'],
    note: '#4C35B8',
    noteInk: '#FFFFFF',
    noteSoft: '#D9D3FF',
    green: '#4ADE80',
    red: '#FF7F8A',
    border: '#2B2B42',
    shadow: '#000000',
    tabActive: '#9A8CFF',
    tabInactive: '#9C9CB8',
    greenBg: '#16301F',
    redBg: '#3A1A22',
    dark: true,
  },
};

export const themeOptions: { value: ThemeType; label: string; swatch: string }[] = [
  { value: 'terang', label: 'Terang', swatch: THEMES.terang.accent },
  { value: 'gelap', label: 'Gelap', swatch: THEMES.gelap.bgCard },
];

// Themes saved by earlier versions map onto the new set.
const LEGACY: Record<string, ThemeType> = { light: 'terang', merah: 'terang', biru: 'terang', hijau: 'terang', ungu: 'terang', ocean: 'terang', forest: 'terang', dark: 'gelap', malam: 'gelap' };

const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

function readInitialWebTheme(): ThemeType | null {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return null;
  try {
    const stored = localStorage.getItem('app_theme');
    if (!stored) return null;
    return stored in THEMES ? (stored as ThemeType) : LEGACY[stored] ?? null;
  } catch {
    return null;
  }
}

interface ThemeContextType {
  theme: ThemeType;
  colors: ThemeColors;
  setTheme: (theme: ThemeType) => Promise<void>;
  /** "Rp25.000" */
  formatCurrency: (amount: number) => string;
  /** "25.000", for layouts that set "Rp" separately */
  formatNumber: (amount: number) => string;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [theme, setThemeState] = useState<ThemeType>(() => readInitialWebTheme() ?? 'terang');
  const [isLoaded, setIsLoaded] = useState(() => Platform.OS === 'web');

  useEffect(() => {
    if (Platform.OS === 'web') return;
    AsyncStorage.getItem('app_theme').then((stored) => {
      const value = stored && (stored in THEMES ? stored as ThemeType : LEGACY[stored]);
      if (value) setThemeState(value);
    }).catch(() => {}).finally(() => setIsLoaded(true));
  }, []);

  const setTheme = useCallback(async (newTheme: ThemeType) => {
    setThemeState(newTheme);
    await AsyncStorage.setItem('app_theme', newTheme);
  }, []);

  const value = useMemo<ThemeContextType>(() => ({
    theme,
    colors: THEMES[theme],
    setTheme,
    formatCurrency: rupiah.format,
    formatNumber: plain.format,
  }), [theme, setTheme]);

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
