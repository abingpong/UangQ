// Pure helpers for reading AI capture output: validation, prompt, and normalisation. No imports.

export type CaptureKind = 'receipt' | 'voice';

export interface TransactionDraft {
  type: 'income' | 'expense';
  amount: number | null;
  note: string;
  merchant: string | null;
  date: string | null;
  category: string | null;
  walletId?: string | null;
  source?: 'local' | 'ai';
  confidence: 'high' | 'medium' | 'low';
  transcript: string | null;
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const AUDIO_TYPES = ['audio/webm', 'audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'audio/ogg', 'audio/wav'];
/** Base64 length cap (~6 MB of binary), under the Gemini 20 MB inline request limit. */
export const MAX_BASE64_LENGTH = 8_000_000;
const MAX_AMOUNT = 1_000_000_000_000;

export interface CaptureRequest {
  kind: CaptureKind;
  mimeType: string;
  data: string;
  today: string;
  categories: { income: string[]; expense: string[] };
}

export function readCaptureRequest(body: unknown): CaptureRequest | string {
  if (!body || typeof body !== 'object') return 'Permintaan tidak valid.';
  const value = body as Record<string, unknown>;
  const kind = value.kind;
  if (kind !== 'receipt' && kind !== 'voice') return 'Jenis input tidak dikenali.';
  const rawMime = typeof value.mimeType === 'string' ? value.mimeType.split(';')[0].trim().toLowerCase() : '';
  const mimeType = kind === 'voice' && rawMime === 'video/webm'
    ? 'audio/webm'
    : kind === 'voice' && rawMime === 'video/mp4'
      ? 'audio/mp4'
      : rawMime;
  const allowed = kind === 'receipt' ? IMAGE_TYPES : AUDIO_TYPES;
  if (!allowed.includes(mimeType)) return kind === 'receipt' ? 'Format foto tidak didukung.' : 'Format rekaman tidak didukung.';
  const data = typeof value.data === 'string' ? value.data.replace(/^data:[^,]*,/, '') : '';
  if (!data || !/^[A-Za-z0-9+/=\s]+$/.test(data)) return 'File kosong atau rusak.';
  if (data.length > MAX_BASE64_LENGTH) return kind === 'receipt' ? 'Foto terlalu besar.' : 'Rekaman terlalu panjang.';
  const today = typeof value.today === 'string' && isCalendarDate(value.today) ? value.today : '';
  if (!today) return 'Tanggal perangkat tidak valid.';
  const categories = readCategories(value.categories);
  return { kind, mimeType, data, today, categories };
}

function readCategories(value: unknown) {
  const source = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const list = (input: unknown) => Array.isArray(input)
    ? [...new Set(input.filter((name): name is string => typeof name === 'string').map((name) => name.trim().slice(0, 40)).filter(Boolean))].slice(0, 40)
    : [];
  return { income: list(source.income), expense: list(source.expense) };
}

export function isCalendarDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function text(value: unknown, max: number) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Validates the model's JSON. Anything doubtful becomes null so the person fills it in. */
export function normalizeDraft(raw: unknown, request: Pick<CaptureRequest, 'today' | 'categories'>): TransactionDraft {
  const value = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const type = value.type === 'income' ? 'income' : 'expense';

  let amount: number | null = null;
  const rawAmount = typeof value.amount === 'string' ? Number(value.amount.replace(/[^\d]/g, '')) : value.amount;
  if (typeof rawAmount === 'number' && Number.isFinite(rawAmount) && rawAmount > 0 && rawAmount < MAX_AMOUNT) {
    amount = Math.round(rawAmount);
  }

  const rawDate = text(value.date, 10);
  // Receipts sometimes carry misread years; never accept a date after today.
  const date = rawDate && isCalendarDate(rawDate) && rawDate <= request.today ? rawDate : null;

  const allowed = request.categories[type];
  const rawCategory = text(value.category, 40).toLowerCase();
  const category = allowed.find((name) => name.toLowerCase() === rawCategory) ?? null;

  const merchant = text(value.merchant, 60) || null;
  const note = text(value.note, 120) || merchant || '';
  const confidence = value.confidence === 'high' || value.confidence === 'medium' ? value.confidence : 'low';
  const transcript = text(value.transcript, 300) || null;

  return { type, amount, note, merchant, date, category, confidence: amount === null ? 'low' : confidence, transcript };
}

export function buildPrompt(request: Pick<CaptureRequest, 'kind' | 'today' | 'categories'>) {
  const source = request.kind === 'receipt'
    ? 'The attachment is a photo of a receipt (struk/nota) from Indonesia.'
    : 'The attachment is a short voice note in Indonesian describing one money transaction.';
  return [
    'You extract ONE personal-finance transaction for an Indonesian Rupiah ledger app.',
    source,
    `Today is ${request.today}.`,
    'Rules:',
    '- amount: the final total actually paid or received, as an integer in Rupiah (no decimals). On receipts use the grand total after discounts and tax, not subtotal, cash tendered, or change. In speech, "25 ribu" = 25000, "1,5 juta" = 1500000, "goceng" = 5000, "ceban" = 10000. If unsure, null.',
    '- type: "income" only when money is clearly received (gaji, transfer masuk, dibayar). Otherwise "expense".',
    '- date: YYYY-MM-DD from the receipt or speech ("kemarin" = the day before today). If absent, null.',
    '- merchant: store or counterparty name, else null.',
    '- note: a short Indonesian description, max 8 words, e.g. "Belanja Indomaret" or "Makan siang".',
    `- category: choose exactly one from expense categories ${JSON.stringify(request.categories.expense)} or income categories ${JSON.stringify(request.categories.income)} matching the type; null if none fits.`,
    request.kind === 'voice' ? '- transcript: what was said, verbatim, in Indonesian.' : '- transcript: null.',
    '- confidence: "high" when the total is clearly legible or clearly spoken, "medium" when inferred, "low" when guessed.',
    'If the attachment is not a receipt or does not describe a transaction, return amount null and confidence "low".',
  ].join('\n');
}
