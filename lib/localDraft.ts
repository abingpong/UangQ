import type { TransactionDraft } from './draft.ts';
import { SPOKEN_AMOUNT_REGEX, parseSpokenRupiah } from './transactionInput.ts';

/** Keywords that point a spoken phrase at a category, checked in order. Lower-case, whole words or stems. */
const EXPENSE_HINTS: [string, RegExp][] = [
  ['Makanan & Minuman', /\b(makan|minum|kopi|nasi|sarapan|ngopi|resto|warung|warteg|padang|bakso|mie|ayam|teh|jus|snack|gofood|grabfood|starbucks)\w*/],
  ['Transportasi', /\b(bensin|bbm|pertalite|pertamax|parkir|ojek|ojol|gojek|grab|maxim|indrive|taksi|taxi|kereta|krl|mrt|bus|busway|tol|angkot|tiket pesawat)\w*/],
  ['Tagihan', /\b(listrik|pln|token|air|pdam|wifi|internet|indihome|biznet|pulsa|kuota|telkomsel|tagihan|cicilan|sewa|kos|kontrakan|bpjs)\w*/],
  ['Belanja', /\b(belanja|beli|indomaret|alfamart|alfamidi|superindo|supermarket|shopee|tokopedia|lazada|baju|sepatu|sabun)\w*/],
  ['Kesehatan', /\b(obat|dokter|apotek|klinik|rumah sakit|vitamin)\w*/],
  ['Hiburan', /\b(nonton|bioskop|film|netflix|spotify|game|konser)\w*/],
  ['Jajan', /\b(jajan|cemilan|es krim|boba|mixue|martabak|gorengan)\w*/],
  ['Akademik', /\b(buku|kuliah|sekolah|spp|kursus|les|fotokopi|print)\w*/],
  ['Olahraga', /\b(gym|futsal|badminton|renang|olahraga)\w*/],
  ['Kecantikan', /\b(salon|skincare|potong rambut|kosmetik|makeup|barbershop)\w*/],
  ['Jalan-jalan', /\b(liburan|hotel|wisata|jalan-jalan|tiket masuk)\w*/],
];

const INCOME_HINTS: [string, RegExp][] = [
  ['Gaji', /\b(gaji|gajian|upah|honor)\w*/],
  ['Bonus', /\b(bonus|thr|insentif|cashback|refund)\w*/],
  ['Freelance', /\b(freelance|proyek|project|klien|job)\w*/],
  ['Uang Saku', /\b(uang saku|jajan dari|dikasih|transfer dari|transferan)\w*/],
  ['Hadiah', /\b(hadiah|kado|angpao|angpau)\w*/],
  ['Investasi', /\b(dividen|bunga|profit|cuan)\w*/],
];

const INCOME_WORDS = /\b(terima|diterima|dapat|dapet|masuk|pemasukan|gaji|gajian|bonus|thr|cashback|refund|dibayar|transfer dari|transferan|dikasih|hadiah|dividen)\w*/;

function pick(hints: [string, RegExp][], text: string, allowed: string[]) {
  return hints.find(([name, pattern]) => allowed.includes(name) && pattern.test(text))?.[0] ?? null;
}

function shiftUtcDate(today: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!match) return today;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) - deltaDays));
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseRelativeDate(lower: string, today: string): string {
  if (/\bkemarin\s+lusa\b/.test(lower)) return shiftUtcDate(today, 2);
  if (/\bkemarin\b/.test(lower)) return shiftUtcDate(today, 1);
  const daysAgo = /\b(\d{1,2})\s+hari\s+(?:yang\s+)?lalu\b/.exec(lower);
  if (daysAgo) {
    const n = Number(daysAgo[1]);
    if (n >= 1 && n <= 30) return shiftUtcDate(today, n);
  }
  return today;
}

function matchWalletId(lower: string, wallets?: readonly { id: string; name: string }[]): string | null {
  if (!wallets?.length) return null;
  const sorted = [...wallets].sort((a, b) => b.name.trim().length - a.name.trim().length);
  for (const wallet of sorted) {
    const name = wallet.name.trim();
    if (!name) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(lower)) return wallet.id;
  }
  return null;
}

/**
 * Turns a spoken or typed phrase into a draft without any server: the offline fallback for voice capture.
 * The amount must be unambiguous (one figure); everything else is a best guess the person reviews.
 */
export function localDraft(
  phrase: string,
  categories: { income: string[]; expense: string[] },
  today: string,
  wallets?: readonly { id: string; name: string }[],
): TransactionDraft {
  const text = phrase.trim();
  const lower = text.toLowerCase();
  const type = INCOME_WORDS.test(lower) ? 'income' : 'expense';
  const category = type === 'income' ? pick(INCOME_HINTS, lower, categories.income) : pick(EXPENSE_HINTS, lower, categories.expense);
  const amount = parseSpokenRupiah(text);
  const date = parseRelativeDate(lower, today);
  const walletId = matchWalletId(lower, wallets);
  const note = text
    .replace(/\bkemarin\s+lusa\b|\bkemarin\b|\b\d{1,2}\s+hari\s+(?:yang\s+)?lalu\b/gi, ' ')
    .replace(/(?:rp\s*)?\d+(?:[.,]\d+)*\s*(?:ribu|rb|k|juta|jt|miliar|rupiah)?/gi, ' ')
    .replace(SPOKEN_AMOUNT_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, 8)
    .join(' ');
  return {
    type,
    amount,
    note: note ? note[0].toUpperCase() + note.slice(1) : '',
    merchant: null,
    date,
    category,
    walletId,
    source: 'local',
    confidence: amount === null || !category ? 'low' : 'medium',
    transcript: text,
  };
}

/**
 * Splits a compound phrase (e.g. `"beli kopi 25rb sama parkir 5rb"`) into multiple transaction drafts
 * ONLY when >= 2 segments each yield a valid Rupiah amount; otherwise returns a single `[localDraft(...)]`.
 */
export function parseMultiLocalDraft(
  phrase: string,
  categories: { income: string[]; expense: string[] },
  today: string,
  wallets?: readonly { id: string; name: string }[],
): TransactionDraft[] {
  const trimmed = phrase.trim();
  if (!trimmed) return [];
  const parts = trimmed
    .split(/(?:\s+(?:sama|dan|plus)\s+|;|\n|\s+\+\s+)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const drafts = parts.map((part) => localDraft(part, categories, today, wallets));
    const withAmount = drafts.filter((d) => d.amount !== null && d.amount > 0);
    if (withAmount.length >= 2) {
      // Carry over a detected walletId/date from the full phrase if individual chunks omitted them.
      const sharedWallet = drafts.find((d) => d.walletId)?.walletId ?? null;
      const sharedDate = drafts.find((d) => d.date !== today)?.date ?? today;
      return withAmount.map((d) => ({
        ...d,
        walletId: d.walletId ?? sharedWallet,
        date: d.date === today ? sharedDate : d.date,
      }));
    }
  }

  return [localDraft(trimmed, categories, today, wallets)];
}
