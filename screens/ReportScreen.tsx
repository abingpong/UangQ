import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Download, RefreshCw } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import {
  getCustomReportRange,
  getReportRange,
  reportDateFields,
  reportRangeLabel,
  shiftReportRange,
  type ReportPeriod,
  type ReportRange,
} from '../lib/report';
import { exportReportCsv, fetchReport, fetchReportAccounts } from '../lib/reportData';
import { fonts } from '../constants/type';
import { GradientCard, Nominal } from '../components/Money';
import { PieChart } from '../components/PieChart';
import { CategoryIcon, categoryLook } from '../components/CategoryIcon';
import { WalletBadge } from '../components/WalletNote';
import type { ReportTransaction } from '../lib/report';

const periods: { value: ReportPeriod; label: string }[] = [
  { value: 'daily', label: 'Harian' },
  { value: 'weekly', label: 'Mingguan' },
  { value: 'monthly', label: 'Bulanan' },
  { value: 'custom', label: 'Kustom' },
];

type Result<T> = {
  owner: string;
  key: string;
  revision: number;
  status: 'loading' | 'ready' | 'error';
  last?: { key: string; data: T };
};

function useReportResource<T>(
  owner: string | undefined,
  key: string,
  revision: number,
  load: (owner: string, signal: AbortSignal) => Promise<T>,
) {
  const [result, setResult] = useState<Result<T>>();

  useFocusEffect(useCallback(() => {
    if (!owner) return;
    const controller = new AbortController();
    const request = { owner, key, revision };
    setResult(previous => ({
      ...request,
      status: 'loading',
      last: previous?.owner === owner ? previous.last : undefined,
    }));
    void load(owner, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setResult({ ...request, status: 'ready', last: { key, data } });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult(previous => ({
          ...request,
          status: 'error',
          last: previous?.owner === owner ? previous.last : undefined,
        }));
      });
    return () => controller.abort();
  }, [owner, key, revision, load]));

  const current = result?.owner === owner ? result : undefined;
  const status = current?.key === key && current.revision === revision ? current.status : 'loading';
  return {
    last: current?.last,
    pending: Boolean(owner && status === 'loading'),
    error: status === 'error',
  };
}

export default function ReportScreen() {
  const { user } = useAuth();
  const { colors, formatCurrency, formatNumber } = useTheme();
  const [selection, setSelection] = useState<{ period: ReportPeriod; range: ReportRange }>(() => ({
    period: 'monthly',
    range: getReportRange('monthly', new Date()),
  }));
  const [draft, setDraft] = useState(() => reportDateFields(selection.range));
  const [dateError, setDateError] = useState(false);
  const [accountFilter, setAccountFilter] = useState<{ owner: string; id: string }>();
  const [revision, setRevision] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [failedExport, setFailedExport] = useState<{ key: string; message: string }>();
  const exportInProgress = useRef(false);

  const owner = user?.id;
  const forceAccountsRef = useRef(false);
  const forceReportRef = useRef(false);
  const loadAccounts = useCallback((userId: string, signal: AbortSignal) => {
    const force = forceAccountsRef.current;
    forceAccountsRef.current = false;
    return fetchReportAccounts(userId, signal, force);
  }, []);
  const accounts = useReportResource(owner, 'accounts', revision, loadAccounts);
  const wallets = accounts.last?.data;
  const requestedAccount = accountFilter?.owner === owner ? accountFilter?.id : undefined;
  const accountId = requestedAccount && (!wallets || wallets.some(wallet => wallet.id === requestedAccount))
    ? requestedAccount
    : null;
  const { period, range } = selection;
  const reportKey = JSON.stringify([owner, accountId, period, range.start, range.end]);
  const loadReport = useCallback((userId: string, signal: AbortSignal) => {
    const force = forceReportRef.current;
    forceReportRef.current = false;
    return fetchReport(userId, accountId, period, range, signal, force);
  }, [accountId, period, range]);
  const report = useReportResource(owner, reportKey, revision, loadReport);
  const snapshot = report.last?.data;
  const matchesFilters = report.last?.key === reportKey;
  const canExport = Boolean(matchesFilters && !report.pending && snapshot?.transactions.length && !exporting);
  const dates = reportDateFields(range);

  const retry = () => {
    forceAccountsRef.current = true;
    forceReportRef.current = true;
    setRevision(value => value + 1);
  };

  function selectPeriod(value: ReportPeriod) {
    if (value === period) return;
    const nextRange = value === 'custom' ? range : getReportRange(value, new Date());
    setSelection({ period: value, range: nextRange });
    setDraft(reportDateFields(nextRange));
    setDateError(false);
  }

  function movePeriod(direction: -1 | 1) {
    const next = shiftReportRange(period, range, direction);
    setSelection({ period, range: next });
    setDraft(reportDateFields(next));
    setDateError(false);
  }

  function applyDates() {
    const next = getCustomReportRange(draft.from, draft.to);
    setDateError(!next);
    if (!next) return;
    setDraft(reportDateFields(next));
    if (next.start.getTime() !== range.start.getTime() || next.end.getTime() !== range.end.getTime()) {
      setSelection({ period: 'custom', range: next });
    }
  }

  async function download() {
    if (!snapshot || !canExport || exportInProgress.current) return;
    exportInProgress.current = true;
    setExporting(true);
    setFailedExport(undefined);
    try {
      const available = await exportReportCsv(snapshot.transactions, snapshot.range);
      if (!available) setFailedExport({ key: reportKey, message: 'Berbagi file tidak tersedia di perangkat ini.' });
    } catch {
      setFailedExport({ key: reportKey, message: 'Gagal menyiapkan file CSV. Coba lagi.' });
    } finally {
      exportInProgress.current = false;
      setExporting(false);
    }
  }

  const oldWallet = snapshot?.accountId
    ? wallets?.find(wallet => wallet.id === snapshot.accountId)?.name ?? snapshot.transactions[0]?.account ?? 'Dompet terpilih'
    : 'Semua dompet';
  const oldSelection = snapshot && `${reportRangeLabel(snapshot.period, snapshot.range)} · ${oldWallet}`;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bgPrimary }]} edges={['top']}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={styles.content}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.pageTitle, { color: colors.textPrimary }]}>
              Laporan
            </Text>
            {owner && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Perbarui laporan"
                disabled={report.pending || accounts.pending}
                onPress={retry}
                style={[styles.iconButton, { backgroundColor: colors.bgCard }]}
              >
                <RefreshCw size={18} color={report.pending || accounts.pending ? colors.textMuted : colors.textPrimary} />
              </Pressable>
            )}
          </View>

          <View style={styles.chips}>
            {periods.map(item => (
              <FilterChip key={item.value} label={item.label} selected={period === item.value} onPress={() => selectPeriod(item.value)} />
            ))}
          </View>
          <View style={[styles.periodNav, { backgroundColor: colors.bgCard }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Periode sebelumnya" onPress={() => movePeriod(-1)} style={styles.iconButton}>
              <ChevronLeft size={20} color={colors.textPrimary} />
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={[styles.periodTitle, { color: colors.textPrimary }]}>
              {reportRangeLabel(period, range)}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Periode berikutnya" onPress={() => movePeriod(1)} style={styles.iconButton}>
              <ChevronRight size={20} color={colors.textPrimary} />
            </Pressable>
          </View>

          {period === 'custom' && (
            <View style={[styles.customForm, { backgroundColor: colors.bgCard }]}>
              <View style={styles.dateFields}>
                {([{ key: 'from', label: 'Tanggal awal' }, { key: 'to', label: 'Tanggal akhir' }] as const).map(field => (
                  <View key={field.key} style={styles.dateField}>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>{field.label}</Text>
                    <TextInput
                      accessibilityLabel={field.label}
                      accessibilityHint="Gunakan format tahun-bulan-tanggal"
                      value={draft[field.key]}
                      onChangeText={value => {
                        setDraft(previous => ({ ...previous, [field.key]: value }));
                        setDateError(false);
                      }}
                      keyboardType="numbers-and-punctuation"
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.input, { color: colors.textPrimary, backgroundColor: colors.bgInput, borderColor: colors.border }]}
                    />
                  </View>
                ))}
              </View>
              {dateError && (
                <Text accessibilityRole="alert" selectable style={[styles.label, { color: colors.red }]}>
                  Masukkan tanggal yang valid dengan format YYYY-MM-DD. Tanggal akhir harus sama atau setelah tanggal awal.
                </Text>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={applyDates}
                disabled={dates.from === draft.from && dates.to === draft.to}
                style={[
                  styles.applyButton,
                  { backgroundColor: colors.accent },
                  dates.from === draft.from && dates.to === draft.to && styles.disabled,
                ]}
              >
                <Text style={[styles.buttonText, { color: colors.onAccent }]}>Terapkan tanggal</Text>
              </Pressable>
            </View>
          )}

          {owner && (
            <View style={styles.walletFilter}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Dompet</Text>
              <ScrollView
                horizontal
                contentContainerStyle={styles.walletChips}
                showsHorizontalScrollIndicator
              >
                <FilterChip label="Semua dompet" selected={accountId === null} onPress={() => setAccountFilter(undefined)} />
                {wallets?.map(wallet => (
                  <FilterChip
                    key={wallet.id}
                    label={wallet.name}
                    selected={wallet.id === accountId}
                    onPress={() => setAccountFilter({ owner, id: wallet.id })}
                  />
                ))}
              </ScrollView>
              {accounts.error && (
                <ReportStatus
                  message={wallets ? 'Daftar dompet gagal diperbarui.' : 'Daftar dompet gagal dimuat.'}
                  onRetry={retry}
                />
              )}
              {accounts.pending && !wallets && <ReportStatus message="Memuat daftar dompet…" busy />}
            </View>
          )}

          {!owner && <ReportStatus message="Masuk untuk melihat laporan keuangan." />}
          {report.pending && (
            <ReportStatus
              message={oldSelection && !matchesFilters
                ? `Memuat laporan. Sementara ini menampilkan ${oldSelection}.`
                : snapshot ? 'Memperbarui laporan…' : 'Memuat laporan…'}
              busy
            />
          )}
          {report.error && (
            <ReportStatus
              message={oldSelection
                ? `Laporan gagal diperbarui. Menampilkan data terakhir untuk ${oldSelection}.`
                : 'Laporan gagal dimuat.'}
              onRetry={retry}
            />
          )}

          {snapshot && (
            <>
              <GradientCard>
                <Text style={[styles.noteLabel, { color: colors.noteSoft }]}>Arus kas bersih</Text>
                <Nominal
                  value={formatNumber(Math.abs(snapshot.income - snapshot.expense))}
                  sign={snapshot.income - snapshot.expense < 0 ? '−' : '+'}
                  color={colors.noteInk}
                  max={36}
                />
                <View style={styles.summary}>
                  <SummaryTile label="Pemasukan" value={`+${formatNumber(snapshot.income)}`} />
                  <SummaryTile label="Pengeluaran" value={`−${formatNumber(snapshot.expense)}`} />
                </View>
              </GradientCard>
              {snapshot.transactions.length > 0 ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    aria-busy={exporting}
                    disabled={!canExport}
                    onPress={download}
                    style={[styles.exportButton, { backgroundColor: colors.bgCard }, !canExport && styles.disabled]}
                  >
                    {exporting ? <ActivityIndicator size="small" color={colors.textPrimary} /> : <Download size={18} color={colors.textPrimary} />}
                    <Text style={[styles.buttonText, { color: colors.textPrimary }]}>{exporting ? 'Menyiapkan CSV…' : 'Unduh CSV'}</Text>
                    <Text style={[styles.label, { color: colors.textSecondary }]}>{snapshot.transactions.length} transaksi</Text>
                  </Pressable>
                  {failedExport?.key === reportKey && <ReportStatus message={failedExport.message} />}
                  <CashFlowRatioCard income={snapshot.income} expense={snapshot.expense} />
                  <CashFlowChart buckets={snapshot.buckets} />
                  <CategoryBreakdown transactions={snapshot.transactions} />
                  {accountId === null && (
                    <WalletBreakdown transactions={snapshot.transactions} wallets={wallets} />
                  )}
                </>
              ) : (
                <ReportStatus message={wallets?.length === 0 ? 'Belum ada dompet.' : 'Tidak ada transaksi untuk periode dan dompet ini.'} />
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      aria-pressed={selected}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, {
        backgroundColor: selected ? colors.accent : colors.bgCard,
        borderColor: selected ? colors.accent : colors.border,
      }]}
    >
      <Text style={[styles.buttonText, { color: selected ? colors.onAccent : colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

function ReportStatus({ message, busy, onRetry }: { message: string; busy?: boolean; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.status}>
      {busy && <ActivityIndicator color={colors.accent} size="small" />}
      <Text
        accessibilityRole={onRetry ? 'alert' : undefined}
        accessibilityLiveRegion="polite"
        selectable
        style={[styles.statusText, { color: colors.textSecondary }]}
      >
        {message}
      </Text>
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryButton}>
          <Text style={[styles.buttonText, { color: colors.textPrimary }]}>Coba lagi</Text>
        </Pressable>
      )}
    </View>
  );
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.summaryTile}>
      <Text style={[styles.label, { color: colors.noteSoft }]}>{label}</Text>
      <Text selectable numberOfLines={1} adjustsFontSizeToFit style={[styles.amount, { color: colors.noteInk }]}>{value}</Text>
    </View>
  );
}

function compactFigure(amount: number) {
  const fmt = (value: number) => value.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (amount >= 1e9) return `Rp${fmt(amount / 1e9)} M`;
  if (amount >= 1e6) return `Rp${fmt(amount / 1e6)} jt`;
  if (amount >= 1e3) return `Rp${fmt(amount / 1e3)} rb`;
  return `Rp${fmt(amount)}`;
}

/** Executive summary pie chart comparing total Income vs Expense in the selected period. */
function CashFlowRatioCard({ income, expense }: { income: number; expense: number }) {
  const { colors, formatNumber } = useTheme();
  const totalFlow = income + expense;
  if (totalFlow <= 0) return null;
  const inPct = Math.round((income / totalFlow) * 100);
  const outPct = 100 - inPct;
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : null;

  return (
    <View style={[styles.chart, { backgroundColor: colors.bgCard }]}>
      <View style={styles.ratioHeader}>
        <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary }]}>Rasio arus kas</Text>
        {savingsRate !== null && (
          <View style={[styles.ratioPill, { backgroundColor: savingsRate >= 0 ? colors.greenBg : colors.redBg }]}>
            <Text style={[styles.ratioPillText, { color: savingsRate >= 0 ? colors.green : colors.red }]}>
              {savingsRate >= 0 ? `Hemat ${savingsRate}%` : `Defisit ${Math.abs(savingsRate)}%`}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.ratioBody}>
        <PieChart
          size={94}
          innerRadiusRatio={0}
          slices={[
            { id: 'income', label: 'Pemasukan', value: income, color: colors.green },
            { id: 'expense', label: 'Pengeluaran', value: expense, color: colors.red },
          ]}
        />
        <View style={styles.ratioLegend}>
          <View style={styles.ratioRow}>
            <View style={[styles.legendDot, { backgroundColor: colors.green }]} />
            <View style={styles.ratioText}>
              <Text style={[styles.ratioLabel, { color: colors.textSecondary }]}>Pemasukan</Text>
              <Text numberOfLines={1} style={[styles.ratioVal, { color: colors.textPrimary }]}>+Rp{formatNumber(income)}</Text>
            </View>
            <Text style={[styles.ratioPct, { color: colors.green }]}>{inPct}%</Text>
          </View>
          <View style={styles.ratioRow}>
            <View style={[styles.legendDot, { backgroundColor: colors.red }]} />
            <View style={styles.ratioText}>
              <Text style={[styles.ratioLabel, { color: colors.textSecondary }]}>Pengeluaran</Text>
              <Text numberOfLines={1} style={[styles.ratioVal, { color: colors.textPrimary }]}>−Rp{formatNumber(expense)}</Text>
            </View>
            <Text style={[styles.ratioPct, { color: colors.red }]}>{outPct}%</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

/** Interactive pie chart & ranked category breakdown. Tap any wedge or row to inspect it. */
function CategoryBreakdown({ transactions }: { transactions: ReportTransaction[] }) {
  const { colors, formatNumber } = useTheme();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [selected, setSelected] = useState<number | null>(null);

  const sums = new Map<string, { amount: number; count: number }>();
  for (const item of transactions) {
    if (item.type !== kind) continue;
    const prev = sums.get(item.category) ?? { amount: 0, count: 0 };
    sums.set(item.category, { amount: prev.amount + item.amount, count: prev.count + 1 });
  }
  const rows = [...sums.entries()]
    .filter(([, entry]) => entry.amount > 0)
    .sort((a, b) => b[1].amount - a[1].amount);
  const total = rows.reduce((sum, [, entry]) => sum + entry.amount, 0);

  const pieSlices = (() => {
    const top = rows.slice(0, 6).map(([label, entry]) => ({
      id: label,
      label,
      value: entry.amount,
      color: categoryLook(label, kind).color,
    }));
    const rest = rows.slice(6).reduce((sum, [, entry]) => sum + entry.amount, 0);
    return rest > 0 ? [...top, { id: '__rest__', label: 'Lainnya', value: rest, color: '#94A3B8' }] : top;
  })();

  const activeSlice = selected !== null ? pieSlices[selected] : undefined;
  const centerTitle = activeSlice ? compactFigure(activeSlice.value) : compactFigure(total);
  const centerSubtitle = activeSlice
    ? `${activeSlice.label} · ${total > 0 ? Math.round((activeSlice.value / total) * 100) : 0}%`
    : (kind === 'expense' ? 'Total keluar' : 'Total masuk');

  return (
    <View style={[styles.chart, { backgroundColor: colors.bgCard }]}>
      <View style={styles.breakHead}>
        <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary }]}>Per kategori</Text>
        <View style={[styles.miniSegment, { backgroundColor: colors.bgInput }]}>
          {(['expense', 'income'] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected: kind === value }}
              onPress={() => { setKind(value); setSelected(null); }}
              style={[styles.miniItem, kind === value && { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.miniText, { color: kind === value ? colors.onAccent : colors.textSecondary }]}>{value === 'expense' ? 'Keluar' : 'Masuk'}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {rows.length ? (
        <>
          <View style={styles.donutRow}>
            <PieChart
              size={168}
              innerRadiusRatio={0.54}
              slices={pieSlices}
              selectedIndex={selected}
              onSelect={(idx) => setSelected((prev) => (prev === idx ? null : idx))}
              centerTitle={centerTitle}
              centerSubtitle={centerSubtitle}
            />
            <Text style={[styles.tapHint, { color: colors.textMuted }]}>Ketuk bagian diagram untuk melihat rincian</Text>
          </View>
          {rows.map(([label, entry], idx) => {
            const share = entry.amount / total;
            const color = categoryLook(label, kind).color;
            const isSelected = idx < pieSlices.length && selected === idx;
            return (
              <Pressable
                key={label}
                accessibilityRole="button"
                onPress={() => { if (idx < pieSlices.length) setSelected((prev) => (prev === idx ? null : idx)); }}
                style={[styles.catRow, isSelected && [styles.catRowActive, { backgroundColor: colors.bgInput }]]}
              >
                <CategoryIcon name={label} type={kind} size={38} />
                <View style={styles.catBody}>
                  <View style={styles.catLine}>
                    <Text numberOfLines={1} style={[styles.catName, { color: colors.textPrimary }]}>{label}</Text>
                    <Text style={[styles.catPct, { color: colors.textPrimary }]}>{Math.round(share * 100)}%</Text>
                  </View>
                  <View style={[styles.catTrack, { backgroundColor: colors.bgInput }]}>
                    <View style={[styles.catBar, { width: `${Math.max(share * 100, 2)}%`, backgroundColor: color }]} />
                  </View>
                  <View style={styles.catMetaRow}>
                    <Text style={[styles.catValue, { color: colors.textSecondary }]}>Rp{formatNumber(entry.amount)}</Text>
                    <Text style={[styles.catCount, { color: colors.textMuted }]}>{entry.count} transaksi</Text>
                  </View>
                </View>
              </Pressable>
            );
          })}
        </>
      ) : (
        <Text style={[styles.label, { color: colors.textSecondary }]}>{kind === 'expense' ? 'Belum ada pengeluaran' : 'Belum ada pemasukan'} pada periode ini.</Text>
      )}
    </View>
  );
}

/** Shows transaction volume distribution per wallet when viewing "Semua dompet". */
function WalletBreakdown({
  transactions,
  wallets,
}: {
  transactions: ReportTransaction[];
  wallets?: { id: string; name: string; type: string; provider_code: string | null }[];
}) {
  const { colors, formatNumber } = useTheme();
  const byWallet = new Map<string, { amount: number; count: number }>();
  for (const tx of transactions) {
    const prev = byWallet.get(tx.account) ?? { amount: 0, count: 0 };
    byWallet.set(tx.account, { amount: prev.amount + Math.abs(tx.amount), count: prev.count + 1 });
  }
  const rows = [...byWallet.entries()].sort((a, b) => b[1].amount - a[1].amount);
  if (rows.length < 2) return null;
  const total = rows.reduce((sum, [, entry]) => sum + entry.amount, 0);

  return (
    <View style={[styles.chart, { backgroundColor: colors.bgCard }]}>
      <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary }]}>Aktivitas per dompet</Text>
      {rows.map(([accountName, entry], idx) => {
        const meta = wallets?.find((w) => w.name === accountName);
        const share = total > 0 ? entry.amount / total : 0;
        const color = walletColor(idx);
        return (
          <View key={accountName} style={styles.catRow}>
            <WalletBadge
              type={meta?.type}
              color={color}
              providerCode={meta?.provider_code}
              walletName={accountName}
              size={34}
            />
            <View style={styles.catBody}>
              <View style={styles.catLine}>
                <Text numberOfLines={1} style={[styles.catName, { color: colors.textPrimary }]}>{accountName}</Text>
                <Text style={[styles.catPct, { color: colors.textPrimary }]}>{Math.round(share * 100)}%</Text>
              </View>
              <View style={[styles.catTrack, { backgroundColor: colors.bgInput }]}>
                <View style={[styles.catBar, { width: `${Math.max(share * 100, 2)}%`, backgroundColor: color }]} />
              </View>
              <View style={styles.catMetaRow}>
                <Text style={[styles.catValue, { color: colors.textSecondary }]}>Rp{formatNumber(entry.amount)}</Text>
                <Text style={[styles.catCount, { color: colors.textMuted }]}>{entry.count} transaksi</Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function CashFlowChart({ buckets }: { buckets: Awaited<ReturnType<typeof fetchReport>>['buckets'] }) {
  const { colors, formatCurrency, formatNumber } = useTheme();
  const [activeBucket, setActiveBucket] = useState<number | null>(null);
  const series = [
    { key: 'income', label: 'Pemasukan', color: colors.green },
    { key: 'expense', label: 'Pengeluaran', color: colors.red },
  ] as const;
  const max = Math.max(1, ...buckets.flatMap(bucket => [bucket.income, bucket.expense]));
  const height = 140;
  const selected = activeBucket !== null ? buckets[activeBucket] : undefined;

  return (
    <View style={[styles.chart, { backgroundColor: colors.bgCard }]}>
      <View style={styles.ratioHeader}>
        <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary }]}>Tren arus kas</Text>
        <Text style={[styles.tapHint, { color: colors.textMuted }]}>Ketuk batang</Text>
      </View>
      <View style={styles.chartRow}>
        {series.map(item => (
          <View key={item.key} style={styles.legend}>
            <View style={[styles.legendDot, { backgroundColor: item.color }]} />
            <Text style={[styles.label, { color: colors.textSecondary }]}>{item.label}</Text>
          </View>
        ))}
      </View>
      {selected && (
        <View style={[styles.bucketPill, { backgroundColor: colors.bgInput }]}>
          <Text style={[styles.bucketPillLabel, { color: colors.textPrimary }]}>{selected.label}</Text>
          <Text style={[styles.bucketPillMeta, { color: colors.green }]}>+Rp{formatNumber(selected.income)}</Text>
          <Text style={[styles.bucketPillMeta, { color: colors.red }]}>−Rp{formatNumber(selected.expense)}</Text>
        </View>
      )}
      <View style={styles.chartCanvas}>
        {/* Y-axis scale labels & horizontal gridlines */}
        <View style={[styles.yAxis, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.yTick, { color: colors.textMuted }]}>{compactFigure(max)}</Text>
          <Text style={[styles.yTick, { color: colors.textMuted }]}>{compactFigure(Math.round(max / 2))}</Text>
          <Text style={[styles.yTick, { color: colors.textMuted }]}>0</Text>
        </View>
        <View style={styles.barsArea}>
          <View style={[styles.gridLines, { height }]} pointerEvents="none">
            {[0, 0.5, 1].map((pos) => (
              <View key={pos} style={[styles.gridLine, { top: `${pos * 100}%`, borderColor: colors.border }]} />
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bars}>
            {buckets.map((bucket, idx) => {
              const isSelected = activeBucket === idx;
              return (
                <Pressable
                  key={bucket.end.toISOString()}
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel={`${bucket.label}: pemasukan ${formatCurrency(bucket.income)}, pengeluaran ${formatCurrency(bucket.expense)}`}
                  onPress={() => setActiveBucket((prev) => (prev === idx ? null : idx))}
                  style={[styles.barGroup, isSelected && [styles.barGroupActive, { backgroundColor: colors.bgInput }]]}
                >
                  <View style={[styles.barPair, { height }]}>
                    {series.map(item => (
                      <View key={item.key} style={[styles.barTrack, { backgroundColor: colors.bgInput }]}>
                        <View style={[styles.barFill, { height: `${(bucket[item.key] / max) * 100}%`, backgroundColor: item.color }]} />
                      </View>
                    ))}
                  </View>
                  <Text numberOfLines={2} style={[styles.barLabel, { color: isSelected ? colors.accent : colors.textSecondary }]}>{bucket.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: 18, paddingTop: 12, paddingBottom: 32, gap: 16 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  pageTitle: { flexShrink: 1, fontSize: 24, fontFamily: fonts.display, letterSpacing: -0.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 22, borderWidth: 1, justifyContent: 'center' },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 13, fontFamily: fonts.semibold },
  periodNav: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, gap: 4, paddingVertical: 4, paddingHorizontal: 4 },
  periodTitle: { flex: 1, fontSize: 16, fontFamily: fonts.semibold, textAlign: 'center' },
  customForm: { padding: 16, gap: 12, borderRadius: 20 },
  dateFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  dateField: { flex: 1, minWidth: 116, gap: 5 },
  input: { minHeight: 48, padding: 12, borderRadius: 14, borderWidth: 1, fontSize: 14, fontFamily: fonts.mono },
  applyButton: { minHeight: 46, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 18, borderRadius: 14 },
  disabled: { opacity: 0.55 },
  walletFilter: { gap: 6 },
  walletChips: { flexDirection: 'row', gap: 8, paddingBottom: 3 },
  label: { fontSize: 13, fontFamily: fonts.regular },
  noteLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  summary: { flexDirection: 'row', gap: 10, marginTop: 12 },
  summaryTile: { flex: 1, minWidth: 0, padding: 12, gap: 2, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)' },
  amount: { fontSize: 16, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  chart: { borderRadius: 20, padding: 16, gap: 12 },
  chartTitle: { fontSize: 16, fontFamily: fonts.bold },
  chartRow: { flexDirection: 'row', gap: 12 },
  legend: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  ratioHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ratioPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  ratioPillText: { fontSize: 12, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  ratioBody: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ratioLegend: { flex: 1, gap: 10, minWidth: 0 },
  ratioRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ratioText: { flex: 1, minWidth: 0 },
  ratioLabel: { fontSize: 12, fontFamily: fonts.regular },
  ratioVal: { fontSize: 13.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  ratioPct: { fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  bucketPill: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  bucketPillLabel: { fontSize: 12.5, fontFamily: fonts.bold, flex: 1, minWidth: 80 },
  bucketPillMeta: { fontSize: 12.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  chartCanvas: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  yAxis: { justifyContent: 'space-between', paddingVertical: 2, minWidth: 44 },
  yTick: { fontSize: 10, fontFamily: fonts.medium, fontVariant: ['tabular-nums'], textAlign: 'right' },
  barsArea: { flex: 1, minWidth: 0, position: 'relative' },
  gridLines: { position: 'absolute', left: 0, right: 0, top: 4 },
  gridLine: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
  bars: { gap: 10, paddingTop: 4, paddingRight: 4, alignItems: 'flex-end' },
  barGroup: { width: 54, alignItems: 'center', gap: 6, paddingVertical: 2, borderRadius: 12 },
  barGroupActive: { paddingHorizontal: 4 },
  barPair: { flexDirection: 'row', gap: 5, alignItems: 'flex-end' },
  barTrack: { width: 13, height: '100%', borderRadius: 7, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 7 },
  barLabel: { fontSize: 10.5, fontFamily: fonts.medium, textAlign: 'center' },
  breakHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  miniSegment: { flexDirection: 'row', borderRadius: 999, padding: 3 },
  miniItem: { paddingHorizontal: 14, minHeight: 34, borderRadius: 999, justifyContent: 'center' },
  miniText: { fontSize: 12.5, fontFamily: fonts.bold },
  donutRow: { alignItems: 'center', paddingVertical: 6, gap: 8 },
  tapHint: { fontSize: 11.5, fontFamily: fonts.medium },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, paddingHorizontal: 6, borderRadius: 14 },
  catRowActive: { paddingVertical: 6 },
  catBody: { flex: 1, gap: 5, minWidth: 0 },
  catLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  catName: { flex: 1, fontSize: 14, fontFamily: fonts.semibold },
  catPct: { fontSize: 13, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  catTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  catBar: { height: '100%', borderRadius: 4 },
  catMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catValue: { fontSize: 12, fontFamily: fonts.medium, fontVariant: ['tabular-nums'] },
  catCount: { fontSize: 11.5, fontFamily: fonts.regular },
  exportButton: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', gap: 8, minHeight: 50, borderRadius: 16, paddingHorizontal: 16 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  statusText: { flex: 1, fontSize: 13, lineHeight: 19, fontFamily: fonts.regular },
  retryButton: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
});
