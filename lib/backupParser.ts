// Pure JSON backup serialization/validation and CSV transaction import parser.
// No React Native or Firebase imports.

export interface BackupWallet {
  id: string;
  name: string;
  type: string;
  provider_code: string | null;
  current_balance: number;
  archived_at: string | null;
}

export interface BackupTransaction {
  id: string;
  account_id: string | null;
  transaction_date: string | null;
  notes: string | null;
  amount: number;
  category: string;
  type: 'income' | 'expense';
  accountName: string;
}

export interface UangQBackupPayload {
  version: 1;
  exportedAt: string;
  wallets: BackupWallet[];
  transactions: BackupTransaction[];
  budgets: Array<{ category: string; limit: number }>;
  goals: Array<{ id: string; name: string; target: number; saved: number; deadline: string | null }>;
  debts: Array<{
    id: string;
    kind: 'lend' | 'borrow';
    person: string;
    amount: number;
    paidAmount?: number;
    note: string | null;
    dueDate: string | null;
    settledAt: string | null;
  }>;
}

export function serializeBackup(payload: Omit<UangQBackupPayload, 'version' | 'exportedAt'>, now = new Date()): string {
  const full: UangQBackupPayload = {
    version: 1,
    exportedAt: now.toISOString(),
    ...payload,
  };
  return JSON.stringify(full, null, 2);
}

export function parseBackupJson(raw: string): { ok: true; data: UangQBackupPayload } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.trim());
  } catch {
    return { ok: false, error: 'Format JSON tidak valid.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Struktur cadangan tidak dikenali.' };
  }
  const obj = parsed as Partial<UangQBackupPayload>;
  if (obj.version !== 1 || !Array.isArray(obj.wallets) || !Array.isArray(obj.transactions)) {
    return { ok: false, error: 'Versi atau isi file cadangan UangQ tidak cocok.' };
  }
  return {
    ok: true,
    data: {
      version: 1,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
      wallets: obj.wallets,
      transactions: obj.transactions,
      budgets: Array.isArray(obj.budgets) ? obj.budgets : [],
      goals: Array.isArray(obj.goals) ? obj.goals : [],
      debts: Array.isArray(obj.debts) ? obj.debts : [],
    },
  };
}

export interface ImportedCsvRow {
  date: Date;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  notes: string | null;
  walletName: string;
}

function splitCsvLine(line: string, delimiter: ',' | ';'): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function stripCsvFormulaEscape(value: string): string {
  return value.startsWith("'") && /^[\t\r\n=+\-@＝＋－＠]/.test(value.slice(1).trimStart())
    ? value.slice(1)
    : value;
}

function parseCsvAmount(raw: string): number | null {
  const cleaned = raw.replace(/rp/gi, '').replace(/\s+/g, '');
  if (!cleaned) return null;
  let numStr = cleaned;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(numStr)) {
    numStr = numStr.replace(/\./g, '');
  } else if (/^-?\d{1,3}(,\d{3})+$/.test(numStr)) {
    numStr = numStr.replace(/,/g, '');
  } else {
    numStr = numStr.replace(/[^0-9.-]/g, '');
  }
  const value = Math.round(Math.abs(Number(numStr)));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function parseCsvDate(raw: string, fallback: Date): Date {
  const text = raw.trim();
  if (!text) return fallback;
  const iso = Date.parse(text);
  if (Number.isFinite(iso)) {
    const d = new Date(iso);
    if (d.getTime() <= fallback.getTime() + 86_400_000) return d;
  }
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  if (dmy) {
    const d = new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 12, 0, 0);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return fallback;
}

/**
 * Parses UangQ-exported CSV or standard CSV (`date,type,amount,category,notes,wallet`)
 * into validated import rows. Skips malformed or zero-amount rows safely.
 */
export function parseTransactionsCsv(
  raw: string,
  categories: { income: readonly string[]; expense: readonly string[] },
  now = new Date(),
): { rows: ImportedCsvRow[]; skipped: number } {
  const text = raw.replace(/^\uFEFF/, '').trim();
  if (!text) return { rows: [], skipped: 0 };

  // Reconstruct logical CSV lines respecting quoted newlines.
  const lines: string[] = [];
  let buffer = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      buffer += ch;
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      if (buffer.trim()) lines.push(buffer);
      buffer = '';
    } else {
      buffer += ch;
    }
  }
  if (buffer.trim()) lines.push(buffer);
  if (lines.length < 2) return { rows: [], skipped: 0 };

  const headerLine = lines[0];
  const delimiter: ',' | ';' = (headerLine.match(/;/g)?.length ?? 0) > (headerLine.match(/,/g)?.length ?? 0) ? ';' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());

  const findIdx = (patterns: RegExp[]) => headers.findIndex((h) => patterns.some((re) => re.test(h)));
  const dateIdx = findIdx([/waktu/, /tanggal/, /date/]);
  const walletIdx = findIdx([/dompet/, /wallet/, /akun/, /account/]);
  const catIdx = findIdx([/kategori/, /category/]);
  const typeIdx = findIdx([/jenis/, /tipe/, /type/]);
  const amountIdx = findIdx([/jumlah/, /nominal/, /amount/, /nilai/]);
  const notesIdx = findIdx([/catatan/, /note/, /keterangan/, /desc/]);

  const rows: ImportedCsvRow[] = [];
  let skipped = 0;

  for (let r = 1; r < lines.length; r += 1) {
    const cols = splitCsvLine(lines[r], delimiter).map(stripCsvFormulaEscape);
    const rawAmount = amountIdx >= 0 ? (cols[amountIdx] ?? '') : (cols[4] ?? cols[1] ?? '');
    const amount = parseCsvAmount(rawAmount);
    if (amount === null) {
      skipped += 1;
      continue;
    }
    const rawType = (typeIdx >= 0 ? (cols[typeIdx] ?? '') : (cols[3] ?? '')).toLowerCase();
    const type: 'income' | 'expense' = /masuk|income|pemasukan|credit|pendapatan/.test(rawType) ? 'income' : 'expense';
    const rawCat = (catIdx >= 0 ? (cols[catIdx] ?? '') : (cols[2] ?? '')).trim().slice(0, 40);
    const allowed = type === 'income' ? categories.income : categories.expense;
    const category = allowed.find((c) => c.toLowerCase() === rawCat.toLowerCase()) || rawCat || 'Lainnya';
    const rawDate = dateIdx >= 0 ? (cols[dateIdx] ?? '') : (cols[0] ?? '');
    const rawNotes = (notesIdx >= 0 ? (cols[notesIdx] ?? '') : (cols[5] ?? '')).trim().slice(0, 300);
    const rawWallet = (walletIdx >= 0 ? (cols[walletIdx] ?? '') : (cols[1] ?? '')).trim().slice(0, 80);

    rows.push({
      date: parseCsvDate(rawDate, now),
      type,
      amount,
      category,
      notes: rawNotes || null,
      walletName: rawWallet,
    });
  }

  return { rows, skipped };
}
