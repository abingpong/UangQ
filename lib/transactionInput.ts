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

const unitDigits = { ribu: 3, rb: 3, juta: 6, jt: 6, miliar: 9 };

export function parseSpokenRupiah(input: string): number | null {
  const explicitAmounts = [...input.matchAll(/(?<![\w-])(?:(?:rp\s*)?(-?\d+(?:[.,]\d+)*)\s*(ribu|rb|juta|jt|miliar)\b|(rp\s*-?\d+(?:[.,]\d+)*|-?\d+(?:[.,]\d+)*\s+rupiah)\b)/gi)];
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

  const groups = input.match(/-?\b\d+(?:[.,]\d+)*/g);
  if (groups?.length !== 1 || /\b(tanggal|bulan|tahun|jam|pukul)\b/i.test(input)) return null;
  return parseRupiah(groups[0]);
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
