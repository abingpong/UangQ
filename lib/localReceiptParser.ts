import { isCalendarDate } from './draft.ts';
import type { TransactionDraft } from './draft.ts';

const KNOWN_MERCHANTS: readonly string[] = [
  'Indomaret',
  'Alfamart',
  'Alfamidi',
  'Superindo',
  'Hypermart',
  'Lawson',
  'FamilyMart',
  'Kopi Kenangan',
  'Janji Jiwa',
  'Fore Coffee',
  'Starbucks',
  'Mixue',
  "McDonald's",
  'KFC',
  'HokBen',
  'Solaria',
  'Mie Gacoan',
  'Pertamina',
  'Shell',
  'BP',
  'Guardian',
  'Watsons',
  'Kimia Farma',
  'K24',
  'Gramedia',
  'MR.DIY',
  'Uniqlo',
  'Miniso',
  'Sociolla',
  'XXI',
  'CGV',
  'Cinepolis',
  'Bluebird',
  'KAI',
];

const MINIMARKETS = new Set(['Indomaret', 'Alfamart', 'Alfamidi', 'Superindo', 'Hypermart', 'Lawson', 'FamilyMart']);

const MERCHANT_SKIP_PREFIX = /^(?:pt\.?\s|cv\.?\s|jl\.?\s|jalan\s|telp\b|tlp\b|npwp\b|no\.?\s|tgl\b|tanggal\b|kasir\b|struk\b|nota\b|receipt\b|terima\s+kasih\b)/i;

const NON_TOTAL_LINE = /\b(sub\s*-?\s*total|tunai|cash|kembali(?:an)?|change|diskon|disc(?:ount)?|potongan|hemat|ppn|pb1|pajak|tax|service|voucher|poin|point|npwp|telp|tlp|hp|no\.?|struk|bon|ref|trace|approval|qty|pcs|item)\b/i;

const PRIORITY_1_LABEL = /\b(grand\s*total|total\s*bayar|total\s*belanja|total\s*harga|total\s*tagihan|jumlah\s*bayar|total\s*pembayaran|net\s*total|amount\s*due)\b/i;
const PRIORITY_2_LABEL = /\b(total|jumlah|tagihan|bayar|harga\s*jual)\b/i;
const PAYMENT_TENDER_LINE = /\b(tunai|cash|kembali(?:an)?|change)\b/i;

const MONTH_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, ags: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

const RECEIPT_CATEGORY_HINTS: [string, RegExp][] = [
  ['Kesehatan', /\b(kimia\s*farma|k24|apotek|apotik|klinik|rumah\s*sakit|rsud|guardian|watsons|obat|vitamin|resep)\b/i],
  ['Transportasi', /\b(pertamina|spbu|shell|bp\b|pertalite|pertamax|solar|dexlite|bensin|parkir|tol\b|bluebird|kai\b|grab|gojek|ojek)\b/i],
  ['Makanan & Minuman', /\b(kopi\s*kenangan|janji\s*jiwa|fore\s*coffee|starbucks|mcdonald|kfc|hokben|solaria|mie\s*gacoan|resto|restoran|warung|warteg|cafe|kafe|coffee|kopi|nasi|mie|ayam|bakso|makan|minum|gofood|grabfood)\b/i],
  ['Jajan', /\b(mixue|boba|gelato|es\s*krim|bakery|roti|martabak|snack|jajan|pastry|donut)\b/i],
  ['Hiburan', /\b(xxi|cgv|cinepolis|bioskop|cinema|tiket\s*nonton|karaoke|game)\b/i],
  ['Tagihan', /\b(pln|listrik|pdam|indihome|biznet|wifi|internet|pulsa|kuota|bpjs|tagihan)\b/i],
  ['Belanja', /\b(indomaret|alfamart|alfamidi|superindo|hypermart|lawson|familymart|mr\.?\s*diy|uniqlo|miniso|sociolla|gramedia|belanja)\b/i],
];

function formatYmd(year: number, month: number, day: number): string | null {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  const ymd = `${y}-${m}-${d}`;
  return isCalendarDate(ymd) ? ymd : null;
}

function normalizeYear(rawYear: number): number {
  if (rawYear >= 100) return rawYear;
  return rawYear >= 70 ? 1900 + rawYear : 2000 + rawYear;
}

export function extractLineAmounts(line: string): number[] {
  const sanitized = line
    .replace(/\b\d{1,4}[./-]\d{1,2}[./-]\d{1,4}\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\s*%/g, ' ')
    .replace(/\b(?:\+?62|0)\d[\d\s-]{6,13}\d\b/g, ' ');

  const amounts: number[] = [];
  const regex = /(?:rp\.?\s*)?(\d{1,3}(?:[., ]\d{3})+(?:[.,]\d{2})?|\d{3,8}(?:[.,]\d{2})?)(?!\d)/gi;
  for (const match of sanitized.matchAll(regex)) {
    const raw = match[1];
    if (!raw || raw.startsWith('0')) continue;
    const withoutCents = raw.replace(/((?:[., ]\d{3})|\d{3})[.,]\d{2}$/, '$1');
    const digits = withoutCents.replace(/[., ]/g, '');
    if (!/^\d+$/.test(digits)) continue;
    const value = Number(digits);
    if (Number.isFinite(value) && value >= 100 && value <= 100_000_000) {
      amounts.push(value);
    }
  }
  return amounts;
}

function extractReceiptDate(ocrText: string, today: string): string | null {
  const candidates: string[] = [];

  for (const m of ocrText.matchAll(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/g)) {
    const ymd = formatYmd(Number(m[1]), Number(m[2]), Number(m[3]));
    if (ymd && ymd <= today) candidates.push(ymd);
  }

  for (const m of ocrText.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b/g)) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = normalizeYear(Number(m[3]));
    const ymd = formatYmd(year, month, day);
    if (ymd && ymd <= today) candidates.push(ymd);
  }

  for (const m of ocrText.matchAll(/\b(\d{1,2})[\s-]+([a-zA-Z]{3,10})[\s-]+(\d{2,4})\b/g)) {
    const month = MONTH_MAP[m[2].toLowerCase()];
    if (!month) continue;
    const ymd = formatYmd(normalizeYear(Number(m[3])), month, Number(m[1]));
    if (ymd && ymd <= today) candidates.push(ymd);
  }

  return candidates[0] ?? null;
}

function extractMerchant(lines: string[]): string | null {
  const topLines = lines.slice(0, 6);
  const topJoined = topLines.join('\n');
  for (const brand of KNOWN_MERCHANTS) {
    const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (pattern.test(topJoined)) return brand;
  }

  for (const rawLine of lines.slice(0, 4)) {
    const cleaned = rawLine.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 3 || cleaned.length > 40) continue;
    if (!/[a-zA-Z]{2,}/.test(cleaned)) continue;
    if (MERCHANT_SKIP_PREFIX.test(cleaned)) continue;
    if (/^\d+$/.test(cleaned.replace(/[.\-/\s]/g, ''))) continue;
    return cleaned;
  }

  return null;
}

function matchCategory(merchant: string | null, ocrText: string, allowedExpense: string[]): string | null {
  if (merchant) {
    for (const [name, pattern] of RECEIPT_CATEGORY_HINTS) {
      if (allowedExpense.includes(name) && pattern.test(merchant)) {
        return name;
      }
    }
  }
  for (const [name, pattern] of RECEIPT_CATEGORY_HINTS) {
    if (allowedExpense.includes(name) && pattern.test(ocrText)) {
      return name;
    }
  }
  return null;
}

function matchWalletId(text: string, wallets?: readonly { id: string; name: string }[]): string | null {
  if (!wallets?.length) return null;
  const sorted = [...wallets].sort((a, b) => b.name.trim().length - a.name.trim().length);
  for (const wallet of sorted) {
    const name = wallet.name.trim();
    if (!name) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(text)) return wallet.id;
  }
  return null;
}

/**
 * Pure Indonesian receipt text parser (0 AI quota): extracts grand total, merchant,
 * transaction date, expense category, and wallet from OCR lines.
 */
export function parseReceiptText(
  ocrText: string,
  categories: { income: string[]; expense: string[] },
  today: string,
  wallets?: readonly { id: string; name: string }[],
): TransactionDraft {
  const lines = ocrText
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let priority1Amount: number | null = null;
  let priority2Amount: number | null = null;
  let fallbackAmount: number | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const lineAmounts = extractLineAmounts(line);
    const nextLine = i + 1 < lines.length ? lines[i + 1] : '';
    const nextAmounts = lineAmounts.length === 0 && nextLine && !NON_TOTAL_LINE.test(nextLine)
      ? extractLineAmounts(nextLine)
      : [];
    const candidateAmounts = lineAmounts.length > 0 ? lineAmounts : nextAmounts;
    const rightmost = candidateAmounts.length > 0 ? candidateAmounts[candidateAmounts.length - 1] : null;

    if (PRIORITY_1_LABEL.test(line) && rightmost !== null) {
      priority1Amount = rightmost;
      continue;
    }

    if (
      PRIORITY_2_LABEL.test(line)
      && !NON_TOTAL_LINE.test(line)
      && !PAYMENT_TENDER_LINE.test(line)
      && rightmost !== null
    ) {
      priority2Amount = rightmost;
      continue;
    }

    if (!NON_TOTAL_LINE.test(line) && !PAYMENT_TENDER_LINE.test(line)) {
      for (const value of lineAmounts) {
        if (value >= 500 && (fallbackAmount === null || value > fallbackAmount)) {
          fallbackAmount = value;
        }
      }
    }
  }

  const totalAmount = priority1Amount ?? priority2Amount;
  const amount = totalAmount ?? fallbackAmount;
  const hasKeywordTotal = totalAmount !== null;

  const merchant = extractMerchant(lines);
  const date = extractReceiptDate(ocrText, today);
  const category = matchCategory(merchant, ocrText, categories.expense);
  const walletId = matchWalletId(ocrText, wallets);

  let note = 'Belanja struk';
  if (merchant) {
    const rawNote = MINIMARKETS.has(merchant) ? `Belanja ${merchant}` : merchant;
    note = rawNote.slice(0, 40).trim();
  }

  let confidence: 'high' | 'medium' | 'low' = 'low';
  if (amount !== null && hasKeywordTotal) {
    confidence = merchant || category ? 'high' : 'medium';
  }

  return {
    type: 'expense',
    amount,
    note,
    merchant,
    date,
    category,
    walletId,
    source: 'local',
    confidence,
    transcript: null,
  };
}
