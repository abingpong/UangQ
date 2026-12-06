import type { TransactionDraft } from './draft.ts';
import { parseSpokenRupiah } from './transactionInput.ts';

/** Keywords that point a spoken phrase at a category, checked in order. Lower-case, whole words or stems. */
const EXPENSE_HINTS: [string, RegExp][] = [
  ['Makanan & Minuman', /\b(makan|minum|kopi|nasi|sarapan|ngopi|resto|warung|bakso|mie|ayam|teh|jus|snack|gofood|grabfood)\w*/],
  ['Transportasi', /\b(bensin|bbm|pertalite|pertamax|parkir|ojek|ojol|gojek|grab|taksi|taxi|kereta|krl|mrt|bus|busway|tol|angkot|tiket pesawat)\w*/],
  ['Tagihan', /\b(listrik|pln|token|air|pdam|wifi|internet|pulsa|kuota|tagihan|cicilan|sewa|kos|kontrakan|bpjs)\w*/],
  ['Belanja', /\b(belanja|beli|indomaret|alfamart|supermarket|shopee|tokopedia|baju|sepatu|sabun)\w*/],
  ['Kesehatan', /\b(obat|dokter|apotek|klinik|rumah sakit|vitamin)\w*/],
  ['Hiburan', /\b(nonton|bioskop|film|netflix|spotify|game|konser)\w*/],
  ['Jajan', /\b(jajan|cemilan|es krim|boba|martabak|gorengan)\w*/],
  ['Akademik', /\b(buku|kuliah|sekolah|spp|kursus|les|fotokopi|print)\w*/],
  ['Olahraga', /\b(gym|futsal|badminton|renang|olahraga)\w*/],
  ['Kecantikan', /\b(salon|skincare|potong rambut|kosmetik|makeup|barbershop)\w*/],
  ['Jalan-jalan', /\b(liburan|hotel|wisata|jalan-jalan|tiket masuk)\w*/],
];

const INCOME_HINTS: [string, RegExp][] = [
  ['Gaji', /\b(gaji|gajian|upah|honor)\w*/],
  ['Bonus', /\b(bonus|thr|insentif)\w*/],
  ['Freelance', /\b(freelance|proyek|project|klien|job)\w*/],
  ['Uang Saku', /\b(uang saku|jajan dari|dikasih|transfer dari)\w*/],
  ['Hadiah', /\b(hadiah|kado|angpao|angpau)\w*/],
  ['Investasi', /\b(dividen|bunga|profit|cuan)\w*/],
];

const INCOME_WORDS = /\b(terima|diterima|dapat|dapet|masuk|pemasukan|gaji|gajian|bonus|thr|dibayar|transfer dari|dikasih|hadiah|dividen)\w*/;

function pick(hints: [string, RegExp][], text: string, allowed: string[]) {
  return hints.find(([name, pattern]) => allowed.includes(name) && pattern.test(text))?.[0] ?? null;
}

/**
 * Turns a spoken or typed phrase into a draft without any server: the offline fallback for voice capture.
 * The amount must be unambiguous (one figure); everything else is a best guess the person reviews.
 */
export function localDraft(phrase: string, categories: { income: string[]; expense: string[] }, today: string): TransactionDraft {
  const text = phrase.trim();
  const lower = text.toLowerCase();
  const type = INCOME_WORDS.test(lower) ? 'income' : 'expense';
  const category = type === 'income' ? pick(INCOME_HINTS, lower, categories.income) : pick(EXPENSE_HINTS, lower, categories.expense);
  const amount = parseSpokenRupiah(text);
  const note = text
    .replace(/(?:rp\s*)?\d+(?:[.,]\d+)*\s*(?:ribu|rb|juta|jt|miliar|rupiah)?/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 8)
    .join(' ');
  return {
    type,
    amount,
    note: note ? note[0].toUpperCase() + note.slice(1) : '',
    merchant: null,
    date: today,
    category,
    confidence: amount === null || !category ? 'low' : 'medium',
    transcript: text,
  };
}
