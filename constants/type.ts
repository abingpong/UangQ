// Font family names registered by useFonts in App.tsx. Use fontFamily only; never pair a
// custom family with fontWeight, which makes Android fall back to the system face.
// Plus Jakarta Sans: one friendly geometric family for display, UI and figures.
export const fonts = {
  display: 'PlusJakartaSans_800ExtraBold',
  displaySemi: 'PlusJakartaSans_700Bold',
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  /** Figures: same family, always rendered with tabular numerals. */
  mono: 'PlusJakartaSans_600SemiBold',
  monoMedium: 'PlusJakartaSans_700Bold',
} as const;

/** Type scale, ratio ~1.2 from a 15px body. */
export const size = { micro: 11, caption: 12, small: 13, body: 15, lead: 17, title: 20, heading: 26 } as const;

/** Corner radii: controls, cards, sheets. */
export const radius = { chip: 999, control: 14, card: 20, sheet: 28 } as const;
