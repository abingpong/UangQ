function parseWholeRupiah(input: string): number | null {
  const value = input.trim().replace(/^rp\s*/i, '');
  if (!/^-?(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(value)) return null;
  const amount = Number(value.replaceAll('.', ''));
  return Number.isSafeInteger(amount) ? amount : null;
}

export function parseInitialBalance(input: string): number | null {
  return parseWholeRupiah(input);
}

export function parseRupiah(input: string): number | null {
  const amount = parseWholeRupiah(input);
  return amount !== null && amount > 0 ? amount : null;
}

const unitDigits = { ribu: 3, rb: 3, k: 3, juta: 6, jt: 6, miliar: 9 };

export const SPOKEN_AMOUNT_WORDS: readonly [string, number][] = [
  ['dua puluh lima ribu', 25_000],
  ['dua puluh ribu', 20_000],
  ['lima belas ribu', 15_000],
  ['dua ratus ribu', 200_000],
  ['seratus ribu', 100_000],
  ['setengah juta', 500_000],
  ['sepuluh ribu', 10_000],
  ['lima ribu', 5_000],
  ['tiga ribu', 3_000],
  ['dua ribu', 2_000],
  ['lima juta', 5_000_000],
  ['tiga juta', 3_000_000],
  ['dua juta', 2_000_000],
  ['satu juta', 1_000_000],
  ['seribu', 1_000],
  ['sejuta', 1_000_000],
  ['seceng', 1_000],
  ['goceng', 5_000],
  ['ceban', 10_000],
  ['noban', 20_000],
  ['goban', 50_000],
  ['cepek', 100_000],
];

const SPOKEN_AMOUNT_MAP = new Map<string, number>(SPOKEN_AMOUNT_WORDS);
export const SPOKEN_AMOUNT_REGEX = new RegExp(
  `\\b(${SPOKEN_AMOUNT_WORDS.map(([phrase]) => phrase.replace(/\s+/g, '\\s+')).join('|')})\\b`,
  'gi',
);

export function parseSpokenRupiah(input: string): number | null {
  const explicitAmounts = [...input.matchAll(/(?<![\w-])(?:(?:rp\s*)?(-?\d+(?:[.,]\d+)*)\s*(ribu|rb|k|juta|jt|miliar)\b|(rp\s*-?\d+(?:[.,]\d+)*|-?\d+(?:[.,]\d+)*\s+rupiah)\b)/gi)];
  if (explicitAmounts.length > 1) return null;
  if (explicitAmounts.length === 1) {
    const [, digits, unit, whole] = explicitAmounts[0];
    if (whole) return parseRupiah(whole.replace(/\s+rupiah$/i, ''));
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(digits)) return null;
    const [integer, fraction = ''] = digits.replaceAll('.', '').split(',');
    const precision = unitDigits[unit.toLowerCase() as keyof typeof unitDigits];
    const significant = fraction.replace(/0+$/, '');
    return significant.length > precision ? null : parseRupiah(integer + significant.padEnd(precision, '0'));
  }

  const withoutRelativeDays = input.replace(/\b\d{1,2}\s+hari\s+(?:yang\s+)?lalu\b/gi, ' ');
  const bareGroups = withoutRelativeDays.match(/-?\b\d+(?:[.,]\d+)*/g);

  const spokenMatches = [...input.matchAll(SPOKEN_AMOUNT_REGEX)];
  if (spokenMatches.length > 1) return null;
  if (spokenMatches.length === 1) {
    if (bareGroups && bareGroups.length > 0) return null;
    const normalizedPhrase = spokenMatches[0][1].toLowerCase().replace(/\s+/g, ' ').trim();
    return SPOKEN_AMOUNT_MAP.get(normalizedPhrase) ?? null;
  }

  if (bareGroups?.length !== 1 || /\b(tanggal|bulan|tahun|jam|pukul)\b/i.test(input)) return null;
  return parseRupiah(bareGroups[0]);
}

export function localDateKey(date: Date): string {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0'))
    .join('-');
}

export function transactionTimestamp(input: string, now = new Date(), original?: string): string | null {
  const value = input.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > localDateKey(now)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (localDateKey(date) !== value) return null;
  if (original && localDateKey(new Date(original)) === value) return original;
  return (value === localDateKey(now) ? now : date).toISOString();
}
