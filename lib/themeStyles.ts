// Pure definitions and resolvers for UangQ's 3 theme styles (Klasik, Hand-drawn, Cartoon)
// plus customizable accent colors. No React Native or Firebase imports.

export type ThemeMode = 'terang' | 'gelap';
export type ThemeStyle = 'default' | 'handwritten' | 'cartoon';

export interface HardShadowSpec {
  offset: number;
  color: string;
}

export interface ThemeColors {
  bgPrimary: string;
  /** Screen container ground: transparent when an animated/textured ThemeBackdrop sits behind it. */
  bgScreen: string;
  bgCard: string;
  /** Opaque surface colour for vector stroke gaps (e.g. pie chart slices). */
  bgCardSolid: string;
  bgInput: string;
  bgTabBar: string;
  bgModal: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  /** @deprecated alias of accent kept for older screens */
  purple: string;
  onAccent: string;
  gradient: readonly [string, string, string];
  note: string;
  noteInk: string;
  noteSoft: string;
  noteTileBg: string;
  noteTileBorder: string;
  /** Highlighter marker tint behind hero amounts in Hand-drawn mode. */
  noteHighlight: string | null;
  green: string;
  red: string;
  border: string;
  shadow: string;
  tabActive: string;
  tabInactive: string;
  greenBg: string;
  redBg: string;
  warning: string;
  warningBg: string;
  dark: boolean;
  statusBarStyle: 'light' | 'dark';

  /* Visual style extensions */
  style: ThemeStyle;
  hasBackdrop: boolean;
  sketchInk: boolean;
  surfaceBorder: string;
  surfaceBorderWidth: number;
  surfaceBorderStyle: 'solid' | 'dashed';
  cardRadius: number;
  controlRadius: number;
  ink: string;
  hardShadow: HardShadowSpec | null;
  fontDisplay: string;
  fontHeading: string;
  fontBold: string;
  fontSemibold: string;
  fontMedium: string;
  fontBody: string;
}

export const DEFAULT_ACCENT_HEX = '#5B47E0';

export const ACCENT_PRESETS: readonly { hex: string; name: string }[] = [
  { hex: '#5B47E0', name: 'Indigo' },
  { hex: '#0E9F6E', name: 'Zamrud' },
  { hex: '#0284C7', name: 'Samudra' },
  { hex: '#E11D48', name: 'Mawar' },
  { hex: '#EA580C', name: 'Oranye' },
  { hex: '#EAB308', name: 'Kuning' },
  { hex: '#9333EA', name: 'Ungu' },
  { hex: '#EC4899', name: 'Pink' },
];

export const THEME_STYLE_OPTIONS: readonly {
  value: ThemeStyle;
}[] = [
  { value: 'default' },
  { value: 'handwritten' },
  { value: 'cartoon' },
];

const VALID_STYLES = new Set<ThemeStyle>(['default', 'handwritten', 'cartoon']);

export function normalizeThemeStyle(raw: string | null | undefined): ThemeStyle {
  if (raw && VALID_STYLES.has(raw as ThemeStyle)) return raw as ThemeStyle;
  return 'default';
}

/** Validates and expands `#RGB` / `#RRGGBB` (with or without `#`) to `#RRGGBB`, or null if invalid. */
export function normalizeHexColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [r, g, b] = cleaned.toUpperCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return null;
}

function parseRgb(hex: string): [number, number, number] {
  const safe = normalizeHexColor(hex) ?? DEFAULT_ACCENT_HEX;
  const n = parseInt(safe.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Linear blend between two hex colours (`ratio = 0` keeps `hexA`, `ratio = 1` returns `hexB`). */
export function mixHex(hexA: string, hexB: string, ratio: number): string {
  const [r1, g1, b1] = parseRgb(hexA);
  const [r2, g2, b2] = parseRgb(hexB);
  const t = Math.max(0, Math.min(1, ratio));
  const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r1 + (r2 - r1) * t)}${toHex(g1 + (g2 - g1) * t)}${toHex(b1 + (b2 - b1) * t)}`;
}

/** Picks high-contrast ink (`#FFFFFF` or `#16162E`) for text sitting directly on `bgHex`. */
export function readableOnColor(bgHex: string): '#FFFFFF' | '#16162E' {
  const [r, g, b] = parseRgb(bgHex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.42 ? '#16162E' : '#FFFFFF';
}

const JAKARTA_FONTS = {
  fontDisplay: 'PlusJakartaSans_800ExtraBold',
  fontHeading: 'PlusJakartaSans_700Bold',
  fontBold: 'PlusJakartaSans_700Bold',
  fontSemibold: 'PlusJakartaSans_600SemiBold',
  fontMedium: 'PlusJakartaSans_500Medium',
  fontBody: 'PlusJakartaSans_400Regular',
} as const;

const HANDWRITTEN_FONTS = {
  fontDisplay: 'PatrickHand_400Regular',
  fontHeading: 'PatrickHand_400Regular',
  fontBold: 'PatrickHand_400Regular',
  fontSemibold: 'PatrickHand_400Regular',
  fontMedium: 'PatrickHand_400Regular',
  fontBody: 'PatrickHand_400Regular',
} as const;

export function resolveThemeColors(
  mode: ThemeMode,
  style: ThemeStyle,
  accentHex?: string | null,
): ThemeColors {
  const isDark = mode === 'gelap';
  const baseHex = normalizeHexColor(accentHex) ?? DEFAULT_ACCENT_HEX;

  const accentLight = baseHex;
  const accentDark = mixHex(baseHex, '#FFFFFF', 0.34);
  const activeAccent = isDark ? accentDark : accentLight;
  const onAccent = readableOnColor(activeAccent);

  const green = isDark ? '#4ADE80' : '#14804A';
  const red = isDark ? '#FF7F8A' : '#D02F3C';
  const greenBg = isDark ? '#16301F' : '#E6F6EC';
  const redBg = isDark ? '#3A1A22' : '#FDECEE';
  const warning = isDark ? '#FBBF24' : '#D97706';
  const warningBg = isDark ? 'rgba(251, 191, 36, 0.16)' : 'rgba(217, 119, 6, 0.14)';

  switch (style) {
    case 'handwritten': {
      const highlight = isDark
        ? mixHex(baseHex, '#2E2920', 0.45)
        : mixHex(baseHex, '#FFFFFF', 0.56);
      const chipAccent = isDark ? accentDark : '#1F1D1A';
      return {
        ...HANDWRITTEN_FONTS,
        style,
        hasBackdrop: true,
        sketchInk: true,
        dark: isDark,
        statusBarStyle: isDark ? 'light' : 'dark',
        bgPrimary: isDark ? '#1D1B18' : '#FAF7F0',
        bgScreen: 'transparent',
        bgCard: isDark ? '#272420' : '#FFFFFF',
        bgCardSolid: isDark ? '#272420' : '#FFFFFF',
        bgInput: isDark ? '#322E28' : '#FAF7F0',
        bgTabBar: isDark ? '#24211D' : '#FAF7F0',
        bgModal: isDark ? '#272420' : '#FFFDF9',
        textPrimary: isDark ? '#F5EFE4' : '#1F1D1A',
        textSecondary: isDark ? '#CEC6B8' : '#57524A',
        textMuted: isDark ? '#A39B8D' : '#787166',
        accent: chipAccent,
        purple: chipAccent,
        onAccent: readableOnColor(chipAccent),
        accentSoft: highlight,
        tabActive: isDark ? accentDark : '#1F1D1A',
        tabInactive: isDark ? '#9E9688' : '#6B655C',
        gradient: isDark ? ['#272420', '#272420', '#272420'] : ['#FFFFFF', '#FFFDF9', '#FFFFFF'],
        note: isDark ? '#272420' : '#FFFFFF',
        noteInk: isDark ? '#F5EFE4' : '#1F1D1A',
        noteSoft: isDark ? '#CEC6B8' : '#57524A',
        noteTileBg: isDark ? '#322E28' : '#FAF7F0',
        noteTileBorder: isDark ? '#D6CEBF' : '#1F1D1A',
        noteHighlight: highlight,
        green: isDark ? '#7ED49E' : '#1E7A46',
        red: isDark ? '#F08B8B' : '#B83333',
        greenBg: isDark ? '#1F3527' : '#DCF5E6',
        redBg: isDark ? '#3A2121' : '#FCE3E3',
        warning: isDark ? '#FBBF24' : '#B45309',
        warningBg: isDark ? 'rgba(251, 191, 36, 0.16)' : 'rgba(217, 119, 6, 0.14)',
        border: isDark ? '#665E52' : '#1F1D1A',
        surfaceBorder: isDark ? '#E4DCCE' : '#1F1D1A',
        surfaceBorderWidth: 1.75,
        surfaceBorderStyle: 'solid',
        cardRadius: 8,
        controlRadius: 10,
        ink: isDark ? '#E4DCCE' : '#1F1D1A',
        shadow: isDark ? '#0B0907' : '#1F1D1A',
        hardShadow: { offset: 3, color: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(31, 29, 26, 0.11)' },
      };
    }

    case 'cartoon': {
      const gradStart = isDark ? mixHex(baseHex, '#000000', 0.25) : baseHex;
      const gradMid = isDark ? mixHex(baseHex, '#D93B78', 0.35) : mixHex(baseHex, '#FF5C8A', 0.34);
      const gradEnd = isDark ? mixHex(baseHex, '#EA7C17', 0.35) : mixHex(baseHex, '#FF9F1C', 0.38);
      const noteInk = readableOnColor(gradMid);
      return {
        ...JAKARTA_FONTS,
        style,
        hasBackdrop: true,
        sketchInk: false,
        dark: isDark,
        statusBarStyle: isDark ? 'light' : 'dark',
        bgPrimary: isDark ? mixHex(baseHex, '#110F22', 0.90) : mixHex(baseHex, '#FFF9E8', 0.92),
        bgScreen: 'transparent',
        bgCard: isDark ? '#211D3E' : '#FFFFFF',
        bgCardSolid: isDark ? '#211D3E' : '#FFFFFF',
        bgInput: isDark ? '#2B264F' : '#FFFDF5',
        bgTabBar: isDark ? '#1E1A38' : '#FFFFFF',
        bgModal: isDark ? '#211D3E' : '#FFFFFF',
        textPrimary: isDark ? '#F7F5FF' : '#18181B',
        textSecondary: isDark ? '#CAC4EA' : '#4A465C',
        textMuted: isDark ? '#A59ECC' : '#6A657D',
        accent: activeAccent,
        purple: activeAccent,
        onAccent,
        accentSoft: isDark ? mixHex(baseHex, '#1D1838', 0.72) : mixHex(baseHex, '#FFFFFF', 0.85),
        tabActive: isDark ? accentDark : baseHex,
        tabInactive: isDark ? '#9E97C4' : '#6A657D',
        gradient: [gradStart, gradMid, gradEnd],
        note: gradMid,
        noteInk,
        noteSoft: noteInk === '#FFFFFF' ? 'rgba(255,255,255,0.86)' : 'rgba(22,22,46,0.78)',
        noteTileBg: noteInk === '#FFFFFF' ? 'rgba(255,255,255,0.18)' : 'rgba(22,22,46,0.10)',
        noteTileBorder: noteInk === '#FFFFFF' ? 'rgba(255,255,255,0.28)' : 'rgba(22,22,46,0.22)',
        noteHighlight: null,
        green: isDark ? '#4ADE80' : '#0E9F6E',
        red: isDark ? '#FF6B81' : '#E11D48',
        greenBg: isDark ? '#143322' : '#E5FAEF',
        redBg: isDark ? '#3F1624' : '#FFE8EE',
        warning,
        warningBg,
        border: isDark ? '#090714' : '#18181B',
        surfaceBorder: isDark ? '#090714' : '#18181B',
        surfaceBorderWidth: 2.5,
        surfaceBorderStyle: 'solid',
        cardRadius: 18,
        controlRadius: 14,
        ink: isDark ? '#090714' : '#18181B',
        shadow: isDark ? '#090714' : '#18181B',
        hardShadow: { offset: 4, color: isDark ? '#090714' : '#18181B' },
      };
    }

    case 'default':
    default: {
      const gradStart = isDark ? mixHex(baseHex, '#000000', 0.32) : mixHex(baseHex, '#000000', 0.14);
      const gradMid = isDark ? mixHex(baseHex, '#000000', 0.12) : baseHex;
      const gradEnd = isDark ? mixHex(baseHex, '#FFFFFF', 0.14) : mixHex(baseHex, '#FFFFFF', 0.22);
      const noteInk = readableOnColor(gradMid);
      const lightBg = baseHex === DEFAULT_ACCENT_HEX ? '#F3F3FA' : mixHex(baseHex, '#F6F6FA', 0.94);
      return {
        ...JAKARTA_FONTS,
        style: 'default',
        hasBackdrop: false,
        sketchInk: false,
        dark: isDark,
        statusBarStyle: isDark ? 'light' : 'dark',
        bgPrimary: isDark ? '#0F0F1A' : lightBg,
        bgScreen: isDark ? '#0F0F1A' : lightBg,
        bgCard: isDark ? '#1A1A2B' : '#FFFFFF',
        bgCardSolid: isDark ? '#1A1A2B' : '#FFFFFF',
        bgInput: isDark ? '#232338' : '#F5F5FB',
        bgTabBar: isDark ? '#17172A' : '#FFFFFF',
        bgModal: isDark ? '#1F1F33' : '#FFFFFF',
        textPrimary: isDark ? '#F2F2FA' : '#16162E',
        textSecondary: isDark ? '#B7B7CE' : '#55556E',
        textMuted: isDark ? '#9C9CB8' : '#6B6B85',
        accent: activeAccent,
        purple: activeAccent,
        onAccent,
        accentSoft: isDark ? mixHex(baseHex, '#18182E', 0.72) : mixHex(baseHex, '#FFFFFF', 0.87),
        tabActive: activeAccent,
        tabInactive: isDark ? '#9C9CB8' : '#7A7A93',
        gradient: [gradStart, gradMid, gradEnd],
        note: gradMid,
        noteInk,
        noteSoft: noteInk === '#FFFFFF' ? 'rgba(255,255,255,0.84)' : 'rgba(22,22,46,0.75)',
        noteTileBg: noteInk === '#FFFFFF' ? 'rgba(255,255,255,0.14)' : 'rgba(22,22,46,0.10)',
        noteTileBorder: 'transparent',
        noteHighlight: null,
        green,
        red,
        greenBg,
        redBg,
        warning,
        warningBg,
        border: isDark ? '#2B2B42' : '#E7E7F1',
        surfaceBorder: isDark ? '#2B2B42' : '#E7E7F1',
        surfaceBorderWidth: 0,
        surfaceBorderStyle: 'solid',
        cardRadius: 20,
        controlRadius: 14,
        ink: isDark ? '#F2F2FA' : '#16162E',
        shadow: isDark ? '#000000' : mixHex(baseHex, '#16162E', 0.55),
        hardShadow: null,
      };
    }
  }
}
