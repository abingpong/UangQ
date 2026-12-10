import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Coffee,
  Layers,
  Mic,
  Moon,
  PenTool,
  ReceiptText,
  ShoppingBag,
  Smile,
  Sparkles,
  Sun,
  Wallet,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useInView } from '../hooks/useInView';

type DemoThemeStyle = 'default' | 'handwritten' | 'cartoon';

interface ParsedDemoItem {
  type: 'income' | 'expense';
  amount: number | null;
  category: string;
  wallet: string | null;
  note: string;
}

const PRESETS = [
  'beli kopi 28rb pakai gopay',
  'gaji masuk 6.5jt ke bca',
  'makan siang 35rb sama parkir 5rb',
  'bayar wifi 350rb lewat mandiri',
] as const;

const SLANG_WORDS: Record<string, number> = {
  goceng: 5_000,
  ceban: 10_000,
  goban: 50_000,
  cepek: 100_000,
  sejuta: 1_000_000,
};

function parseDemoAmount(text: string): number | null {
  const lower = text.toLowerCase();
  for (const [word, val] of Object.entries(SLANG_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(lower)) return val;
  }
  const match = /(?:rp\s*)?(\d+(?:[.,]\d+)?)\s*(jt|juta|rb|ribu|k|m|miliar)?\b/i.exec(lower);
  if (!match) return null;
  const rawNum = match[1];
  const unit = (match[2] ?? '').toLowerCase();
  let num: number;
  if (unit) {
    num = Number(rawNum.replace(',', '.'));
  } else if (/^\d{1,3}(\.\d{3})+$/.test(rawNum)) {
    num = Number(rawNum.replace(/\./g, ''));
  } else {
    num = Number(rawNum.replace(',', '.'));
  }
  if (!Number.isFinite(num) || num <= 0) return null;
  if (unit === 'jt' || unit === 'juta') return Math.round(num * 1_000_000);
  if (unit === 'rb' || unit === 'ribu' || unit === 'k') return Math.round(num * 1_000);
  if (unit === 'm' || unit === 'miliar') return Math.round(num * 1_000_000_000);
  return Math.round(num);
}

function detectDemoWallet(lower: string): string | null {
  const candidates = ['BCA', 'Mandiri', 'GoPay', 'OVO', 'DANA', 'ShopeePay', 'SeaBank', 'Bank Jago', 'Tunai'];
  for (const name of candidates) {
    if (lower.includes(name.toLowerCase())) return name;
  }
  return null;
}

function parseSingleDemoItem(phrase: string): ParsedDemoItem {
  const lower = phrase.toLowerCase();
  const isIncome = /\b(gaji|gajian|bonus|thr|terima|masuk|freelance|refund|hadiah|dividen)\b/.test(lower);
  let category = isIncome ? 'Pemasukan Lainnya' : 'Lainnya';
  if (isIncome) {
    if (/\b(gaji|gajian)\b/.test(lower)) category = 'Gaji';
    else if (/\b(bonus|thr|refund)\b/.test(lower)) category = 'Bonus';
    else if (/\b(freelance|proyek|klien)\b/.test(lower)) category = 'Freelance';
  } else {
    if (/\b(makan|minum|kopi|nasi|sarapan|bakso|ayam|warung|warteg)\b/.test(lower)) category = 'Makanan & Minuman';
    else if (/\b(bensin|parkir|ojek|ojol|gojek|grab|kereta|tol|bbm)\b/.test(lower)) category = 'Transportasi';
    else if (/\b(listrik|wifi|internet|air|pdam|pulsa|kuota|kos|tagihan)\b/.test(lower)) category = 'Tagihan';
    else if (/\b(belanja|beli|indomaret|alfamart|shopee|tokopedia)\b/.test(lower)) category = 'Belanja';
  }
  const amount = parseDemoAmount(phrase);
  const wallet = detectDemoWallet(lower);
  const cleanNote = phrase
    .replace(/(?:rp\s*)?\d+(?:[.,]\d+)?\s*(?:jt|juta|rb|ribu|k|m|miliar)?\b/gi, ' ')
    .replace(/\b(goceng|ceban|goban|cepek|sejuta)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    type: isIncome ? 'income' : 'expense',
    amount,
    category,
    wallet,
    note: cleanNote ? cleanNote[0].toUpperCase() + cleanNote.slice(1) : category,
  };
}

function parseDemoPhrase(input: string): ParsedDemoItem[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  const parts = trimmed.split(/(?:\s+(?:sama|dan|plus)\s+|;|\n|\s+\+\s+)/i).map((s) => s.trim()).filter(Boolean);
  if (parts.length >= 2) {
    const items = parts.map(parseSingleDemoItem).filter((item) => item.amount !== null);
    if (items.length >= 2) {
      const sharedWallet = items.find((i) => i.wallet)?.wallet ?? null;
      return items.map((item) => ({ ...item, wallet: item.wallet ?? sharedWallet }));
    }
  }
  return [parseSingleDemoItem(trimmed)];
}

function categoryIcon(cat: string): LucideIcon {
  if (cat.includes('Makan')) return Coffee;
  if (cat.includes('Transport')) return Zap;
  if (cat.includes('Tagihan')) return ReceiptText;
  if (cat.includes('Belanja')) return ShoppingBag;
  return Wallet;
}

const formatRp = (n: number) => n.toLocaleString('id-ID');

export function InteractiveDemo() {
  const reveal = useInView(0.08);
  const [phrase, setPhrase] = useState<string>(PRESETS[0]);
  const [styleMode, setStyleMode] = useState<DemoThemeStyle>('default');
  const [dark, setDark] = useState(false);

  const items = useMemo(() => parseDemoPhrase(phrase), [phrase]);

  const cardSurface = (() => {
    if (styleMode === 'handwritten') {
      return dark
        ? 'rounded-xl border-2 border-[#e4dcce] bg-[#272420] text-[#f5efe4] font-hand'
        : 'rounded-xl border-2 border-[#1f1d1a] bg-[#fffdf9] text-[#1f1d1a] font-hand';
    }
    if (styleMode === 'cartoon') {
      return dark
        ? 'rounded-2xl border-2 border-[#090714] bg-[#211d3e] text-[#f7f5ff] shadow-lg'
        : 'rounded-2xl border-2 border-[#18181b] bg-white text-[#18181b] shadow-lg';
    }
    return dark
      ? 'rounded-2xl border border-[#2b2b42] bg-[#1a1a2b] text-[#f2f2fa] shadow-xl'
      : 'rounded-2xl border border-[var(--border-subtle)] bg-white text-[var(--text-primary)] shadow-lg';
  })();

  const subText = dark ? 'text-[#b7b7ce]' : 'text-[var(--text-secondary)]';
  const rowBg = dark ? 'bg-[#232338]' : styleMode === 'handwritten' ? 'bg-[#faf7f0]' : 'bg-[var(--bg-subtle)]';

  return (
    <section id="demo" className="scroll-mt-16 border-y border-[var(--border-subtle)] bg-[var(--bg-ground)] py-16 sm:py-20">
      <div
        ref={reveal.ref}
        className={`reveal mx-auto grid max-w-6xl items-start gap-8 px-4 sm:px-6 lg:grid-cols-12 ${
          reveal.visible ? 'reveal-visible' : ''
        }`}
      >
        <div className="lg:col-span-6">
          <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-balance text-[var(--text-primary)] sm:text-4xl">
            Coba Langsung Tanpa Masuk Akun
          </h2>
          <p className="mt-3 max-w-[48ch] text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            Ketik kalimat seperti saat berbicara ke UangQ — termasuk format ringkas seperti{' '}
            <span className="font-semibold text-[var(--text-primary)]">28rb</span>,{' '}
            <span className="font-semibold text-[var(--text-primary)]">6.5jt</span>, atau dua item sekaligus
            memakai kata <span className="font-semibold text-[var(--text-primary)]">sama</span>.
          </p>

          <div className="mt-6 rounded-2xl border border-[var(--border-subtle)] bg-white p-4 shadow-sm">
            <label htmlFor="uangq-demo-input" className="flex items-center gap-2 text-xs font-bold text-[var(--text-secondary)]">
              <Mic className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
              Kalimat transaksi
            </label>
            <input
              id="uangq-demo-input"
              type="text"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              maxLength={120}
              placeholder="Contoh: beli bensin 35rb pakai dana"
              className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition-colors focus:border-[var(--brand-primary)] focus:outline-none"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {PRESETS.map((preset) => {
                const active = phrase === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPhrase(preset)}
                    className={`min-h-[36px] rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-primary)]'
                        : 'border-[var(--border-subtle)] bg-white text-[var(--text-secondary)] hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'default', label: 'Klasik', Icon: Layers },
                { id: 'handwritten', label: 'Hand-drawn', Icon: PenTool },
                { id: 'cartoon', label: 'Cartoon', Icon: Smile },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = styleMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setStyleMode(id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                      : 'border-[var(--border-subtle)] bg-white text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setDark((v) => !v)}
              aria-label={dark ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-white px-4 py-1.5 text-xs font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
            >
              {dark ? <Sun className="h-3.5 w-3.5 text-amber-500" /> : <Moon className="h-3.5 w-3.5 text-[var(--brand-primary)]" />}
              {dark ? 'Terang' : 'Gelap'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className={`p-5 transition-all duration-300 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--brand-primary)]" />
                <span className="text-sm font-bold">
                  {items.length > 1 ? `${items.length} transaksi terdeteksi otomatis` : 'Pratinjau draf UangQ'}
                </span>
              </div>
              <span className={`text-xs font-semibold ${subText}`}>0 kuota AI (lokal)</span>
            </div>

            {items.length === 0 ? (
              <div className={`mt-4 rounded-xl p-4 text-sm ${rowBg} ${subText}`}>
                Ketik nominal dan keterangan transaksi untuk melihat hasil pembacaan otomatisnya.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {items.map((item, idx) => {
                  const Icon = categoryIcon(item.category);
                  const isIncome = item.type === 'income';
                  return (
                    <div key={idx} className={`flex items-center gap-3 rounded-xl p-3.5 ${rowBg}`}>
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          isIncome ? 'bg-emerald-500/15 text-emerald-600' : 'bg-indigo-500/15 text-[var(--brand-primary)]'
                        }`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={2} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">{item.note}</p>
                        <div className={`mt-0.5 flex flex-wrap items-center gap-1.5 text-xs ${subText}`}>
                          <span className="inline-flex items-center gap-1">
                            {isIncome ? <ArrowDownLeft className="h-3 w-3 text-emerald-600" /> : <ArrowUpRight className="h-3 w-3 text-rose-600" />}
                            {item.category}
                          </span>
                          {item.wallet && <span>· {item.wallet}</span>}
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className={`tabular-nums text-sm font-extrabold ${
                            isIncome ? 'text-emerald-600' : 'text-rose-600'
                          } ${styleMode === 'handwritten' && !dark ? 'bg-[#fce96a] px-1.5 py-0.5 rounded' : ''}`}
                        >
                          {item.amount ? `${isIncome ? '+' : '−'}Rp${formatRp(item.amount)}` : 'Nominal?'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
