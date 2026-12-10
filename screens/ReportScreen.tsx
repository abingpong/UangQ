import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Download, RefreshCw, Share2, TrendingDown, TrendingUp, X } from 'lucide-react-native';
import DatePickerField from '../components/DatePickerField';
import { ActionButton, Card, surfaceWebStyle } from '../components/FinanceUI';
import { ReportSkeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import type { TranslationKey } from '../context/LanguageContext';
import { usePrivacy } from '../context/PrivacyContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import {
  canAdvanceReportPeriod,
  getCustomReportRange,
  getReportRange,
  reportDateFields,
  reportRangeLabel,
  shiftReportRange,
  type ReportPeriod,
  type ReportRange,
} from '../lib/report';
import { exportReportCsv, fetchReport, fetchReportAccounts } from '../lib/reportData';
import type { PeriodComparison } from '../lib/insights';
import { tapLight } from '../lib/haptics';
import { fonts } from '../constants/type';
import { GradientCard, Nominal } from '../components/Money';
import { useCustomCategoryVersion } from '../lib/customCategoryRegistry';
import { ChartBloom, Entrance, ScrambleText } from '../components/RevealMotion';
import { PieChart } from '../components/PieChart';
import { CategoryIcon, categoryLook } from '../components/CategoryIcon';
import { WalletBadge } from '../components/WalletNote';
import type { ReportTransaction } from '../lib/report';
import type { MainTabParamList } from '../navigation/MainTabNavigator';

const periods: { value: ReportPeriod; key: TranslationKey }[] = [
  { value: 'daily', key: 'report_daily' },
  { value: 'weekly', key: 'report_weekly' },
  { value: 'monthly', key: 'report_monthly' },
  { value: 'custom', key: 'report_custom' },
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
  const { colors, formatNumber } = useTheme();
  const { locale, t } = useLanguage();
  const { showAmounts, hiddenMask } = usePrivacy();
  const { showToast } = useToast();
  const tabNav = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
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
  const [scrubbingPie, setScrubbingPie] = useState(false);
  const [wrapOpen, setWrapOpen] = useState(false);
  const [wrapHideMoney, setWrapHideMoney] = useState(false);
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
  const reportKey = JSON.stringify([owner, accountId, period, range.start, range.end, locale]);
  const loadReport = useCallback((userId: string, signal: AbortSignal) => {
    const force = forceReportRef.current;
    forceReportRef.current = false;
    return fetchReport(userId, accountId, period, range, signal, force, locale);
  }, [accountId, period, range, locale]);
  const report = useReportResource(owner, reportKey, revision, loadReport);
  const snapshot = report.last?.data;
  const matchesFilters = report.last?.key === reportKey;
  const canExport = Boolean(matchesFilters && !report.pending && snapshot?.transactions.length && !exporting);
  const canAdvance = canAdvanceReportPeriod(period, range);
  const dates = reportDateFields(range);
  const show = (val: number) => (showAmounts ? formatNumber(val) : hiddenMask);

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
  const oldSelection = snapshot && `${reportRangeLabel(snapshot.period, snapshot.range, locale)} · ${oldWallet}`;

  function drillDownCategory(categoryName: string, txKind: 'income' | 'expense') {
    tapLight();
    tabNav.navigate('Riwayat', {
      screen: 'TransactionsList',
      params: {
        accountId: accountId ?? undefined,
        category: categoryName,
        kind: txKind,
        at: Date.now(),
      },
    });
  }

  async function shareMonthlyWrap() {
    if (!snapshot) return;
    const label = reportRangeLabel(snapshot.period, snapshot.range, locale);
    const totalOut = snapshot.expense;
    const savingsRate = snapshot.income > 0 ? Math.round(((snapshot.income - snapshot.expense) / snapshot.income) * 100) : null;
    const catMap = new Map<string, number>();
    for (const tx of snapshot.transactions) {
      if (tx.type !== 'expense') continue;
      catMap.set(tx.category, (catMap.get(tx.category) ?? 0) + tx.amount);
    }
    const topCats = [...catMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const topLines = topCats.map(([cat, amt], idx) => {
      const pct = totalOut > 0 ? Math.round((amt / totalOut) * 100) : 0;
      return wrapHideMoney
        ? `${idx + 1}. ${cat}: ${pct}%`
        : `${idx + 1}. ${cat}: Rp${formatNumber(amt)} (${pct}%)`;
    });

    const lines = [
      `📊 UangQ · ${label}`,
      savingsRate !== null ? (savingsRate >= 0 ? `💚 ${t('report_savingsRate', { pct: savingsRate })}` : `🔻 ${t('report_deficitRate', { pct: Math.abs(savingsRate) })}`) : '',
      !wrapHideMoney ? `⬆️ ${t('common_income')}: +Rp${formatNumber(snapshot.income)}` : '',
      !wrapHideMoney ? `⬇️ ${t('common_expense')}: −Rp${formatNumber(snapshot.expense)}` : '',
      topLines.length ? `\n${t('report_categoryShare')}:\n${topLines.join('\n')}` : '',
    ].filter(Boolean).join('\n');

    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
          await navigator.share({ title: `UangQ · ${label}`, text: lines });
          return;
        }
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(lines);
          showToast(t('report_wrapCopied'));
          return;
        }
      } catch {
        // User cancelled share or clipboard unavailable; try Share fallback below.
      }
    }
    try {
      await Share.share({ message: lines });
    } catch {
      // Ignore user cancel.
    }
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bgScreen }]} edges={['top']}>
      <ScrollView
        scrollEnabled={!scrubbingPie}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={report.pending && !!snapshot} onRefresh={retry} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        <View style={styles.content}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.pageTitle, { color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>
              {t('report_title')}
            </Text>
            {owner && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Perbarui laporan"
                disabled={report.pending || accounts.pending}
                onPress={() => { tapLight(); retry(); }}
                style={[styles.iconButton, { backgroundColor: colors.bgCard, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]}
              >
                <RefreshCw size={18} color={report.pending || accounts.pending ? colors.textMuted : colors.textPrimary} />
              </Pressable>
            )}
          </View>

          <View style={styles.chips}>
            {periods.map(item => (
              <FilterChip key={item.value} label={t(item.key)} selected={period === item.value} onPress={() => { tapLight(); selectPeriod(item.value); }} />
            ))}
          </View>
          <View style={[styles.periodNav, { backgroundColor: colors.bgCard, borderRadius: colors.cardRadius, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Periode sebelumnya" onPress={() => { tapLight(); movePeriod(-1); }} style={styles.iconButton}>
              <ChevronLeft size={20} color={colors.textPrimary} />
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={[styles.periodTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
              {reportRangeLabel(period, range, locale)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Periode berikutnya"
              disabled={!canAdvance}
              onPress={() => { tapLight(); movePeriod(1); }}
              style={[styles.iconButton, !canAdvance && styles.disabled]}
            >
              <ChevronRight size={20} color={canAdvance ? colors.textPrimary : colors.textMuted} />
            </Pressable>
          </View>

          {period === 'custom' && (
            <Card style={styles.customForm}>
              <View style={styles.dateFields}>
                {([{ key: 'from', label: 'Tanggal awal' }, { key: 'to', label: 'Tanggal akhir' }] as const).map(field => (
                  <View key={field.key} style={styles.dateField}>
                    <DatePickerField
                      compact
                      label={field.label}
                      value={draft[field.key]}
                      onChange={value => {
                        setDraft(previous => ({ ...previous, [field.key]: value }));
                        setDateError(false);
                      }}
                      maxDate={field.key === 'from' ? (draft.to || undefined) : undefined}
                      minDate={field.key === 'to' ? (draft.from || undefined) : undefined}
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
            </Card>
          )}

          {owner && (
            <View style={styles.walletFilter}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Dompet</Text>
              <ScrollView
                horizontal
                contentContainerStyle={styles.walletChips}
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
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
          {report.pending && !snapshot && <ReportSkeleton />}
          {report.pending && snapshot && (
            <ReportStatus
              message={oldSelection && !matchesFilters
                ? `Memuat laporan. Sementara ini menampilkan ${oldSelection}.`
                : 'Memperbarui laporan…'}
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
              <Entrance delay={40} distance={16} scaleFrom={0.97} duration={380} playKey={owner}>
                <GradientCard waveKey={`${reportKey}-${revision}`}>
                  <Text style={[styles.noteLabel, { color: colors.noteSoft, fontFamily: colors.fontMedium }]}>{t('report_netFlow')}</Text>
                  <Nominal
                    value={show(Math.abs(snapshot.income - snapshot.expense))}
                    sign={snapshot.income - snapshot.expense < 0 ? '−' : '+'}
                    color={colors.noteInk}
                    max={36}
                    highlight
                    scramble={showAmounts}
                    scrambleKey={`${reportKey}-${revision}`}
                    scrambleDelay={100}
                    scrambleDuration={760}
                  />
                  <View style={styles.summary}>
                    <SummaryTile label={t('common_income')} value={`+${show(snapshot.income)}`} scrambleKey={`${reportKey}-${revision}-in`} active={showAmounts} />
                    <SummaryTile label={t('common_expense')} value={`−${show(snapshot.expense)}`} scrambleKey={`${reportKey}-${revision}-out`} active={showAmounts} />
                  </View>
                </GradientCard>
              </Entrance>
              {snapshot.comparison && (
                <Entrance delay={65} distance={12} duration={340} playKey={owner}>
                  <PeriodComparisonCard comparison={snapshot.comparison} />
                </Entrance>
              )}
              {snapshot.transactions.length > 0 ? (
                <>
                  <Entrance delay={80} distance={12} duration={320} playKey={owner}>
                    <View style={styles.exportRow}>
                      <Pressable
                        accessibilityRole="button"
                        aria-busy={exporting}
                        disabled={!canExport}
                        onPress={download}
                        style={[styles.exportButton, { flex: 1, backgroundColor: colors.bgCard, borderRadius: colors.controlRadius, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors), !canExport && styles.disabled]}
                      >
                        {exporting ? <ActivityIndicator size="small" color={colors.textPrimary} /> : <Download size={18} color={colors.textPrimary} />}
                        <Text style={[styles.buttonText, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{exporting ? t('common_processing') : t('report_exportCsv')}</Text>
                        <Text style={[styles.label, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>{snapshot.transactions.length}</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => { tapLight(); setWrapOpen(true); }}
                        style={[styles.exportButton, { backgroundColor: colors.accentSoft, borderRadius: colors.controlRadius, borderColor: colors.accent, borderWidth: 1 }]}
                      >
                        <Share2 size={17} color={colors.accent} />
                        <Text style={[styles.buttonText, { color: colors.accent, fontFamily: colors.fontBold }]}>{t('report_shareWrap')}</Text>
                      </Pressable>
                    </View>
                  </Entrance>
                  {failedExport?.key === reportKey && <ReportStatus message={failedExport.message} />}
                  <Entrance delay={120} distance={16} duration={380} playKey={owner}>
                    <CashFlowRatioCard income={snapshot.income} expense={snapshot.expense} showAmounts={showAmounts} hiddenMask={hiddenMask} onScrubChange={setScrubbingPie} />
                  </Entrance>
                  <Entrance delay={180} distance={16} duration={380} playKey={owner}>
                    <CashFlowChart buckets={snapshot.buckets} showAmounts={showAmounts} hiddenMask={hiddenMask} />
                  </Entrance>
                  <Entrance delay={240} distance={16} duration={380} playKey={owner}>
                    <CategoryBreakdown transactions={snapshot.transactions} showAmounts={showAmounts} hiddenMask={hiddenMask} onScrubChange={setScrubbingPie} onDrillDown={drillDownCategory} />
                  </Entrance>
                  {accountId === null && (
                    <Entrance delay={300} distance={16} duration={380} playKey={owner}>
                      <WalletBreakdown transactions={snapshot.transactions} wallets={wallets} showAmounts={showAmounts} hiddenMask={hiddenMask} />
                    </Entrance>
                  )}
                </>
              ) : (
                <ReportStatus message={wallets?.length === 0 ? 'Belum ada dompet.' : t('report_empty')} />
              )}
            </>
          )}
        </View>
      </ScrollView>
      {wrapOpen && snapshot && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setWrapOpen(false)}>
          <Pressable accessibilityLabel={t('common_close')} style={styles.wrapScrim} onPress={() => setWrapOpen(false)} />
          <View style={styles.wrapCenter} pointerEvents="box-none">
            <View
              accessibilityViewIsModal
              style={[
                styles.wrapModal,
                {
                  backgroundColor: colors.bgModal,
                  borderRadius: colors.cardRadius + 4,
                  borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border,
                  borderWidth: Math.max(1, colors.surfaceBorderWidth),
                },
                surfaceWebStyle(colors),
              ]}
            >
              <View style={styles.wrapHead}>
                <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>
                  {t('report_wrapTitle')}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={t('common_close')} onPress={() => setWrapOpen(false)} hitSlop={8} style={styles.iconButton}>
                  <X size={18} color={colors.textPrimary} />
                </Pressable>
              </View>
              <GradientCard waveKey={`wrap-${reportKey}`}>
                <Text style={[styles.noteLabel, { color: colors.noteSoft }]}>{reportRangeLabel(snapshot.period, snapshot.range, locale)}</Text>
                <Nominal
                  value={wrapHideMoney || !showAmounts ? hiddenMask : formatNumber(Math.abs(snapshot.income - snapshot.expense))}
                  sign={wrapHideMoney || !showAmounts ? undefined : (snapshot.income - snapshot.expense < 0 ? '−' : '+')}
                  color={colors.noteInk}
                  max={28}
                />
                <View style={styles.summary}>
                  <SummaryTile label={t('common_income')} value={wrapHideMoney || !showAmounts ? hiddenMask : `+${formatNumber(snapshot.income)}`} active={false} />
                  <SummaryTile label={t('common_expense')} value={wrapHideMoney || !showAmounts ? hiddenMask : `−${formatNumber(snapshot.expense)}`} active={false} />
                </View>
              </GradientCard>
              <View style={styles.wrapToggleRow}>
                <Text style={[styles.label, { flex: 1, color: colors.textSecondary, fontFamily: colors.fontMedium }]}>{t('report_wrapHideAmounts')}</Text>
                <Switch
                  value={wrapHideMoney}
                  onValueChange={setWrapHideMoney}
                  trackColor={{ false: colors.border, true: colors.accent }}
                  thumbColor={colors.onAccent}
                />
              </View>
              <ActionButton label={t('report_wrapShare')} onPress={() => { void shareMonthlyWrap(); }} icon={<Share2 size={16} color={colors.onAccent} />} />
            </View>
          </View>
        </Modal>
      )}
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

function SummaryTile({ label, value, scrambleKey, active = true }: { label: string; value: string; scrambleKey?: string; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.summaryTile,
        {
          backgroundColor: colors.noteTileBg,
          borderColor: colors.noteTileBorder,
          borderWidth: colors.sketchInk ? 1.25 : 0,
        },
      ]}
    >
      <Text style={[styles.label, { color: colors.noteSoft, fontFamily: colors.fontMedium }]}>{label}</Text>
      <ScrambleText
        text={value}
        active={active}
        triggerKey={scrambleKey}
        delay={160}
        duration={640}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={[styles.amount, { color: colors.noteInk, fontFamily: colors.fontBold }]}
      />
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

function PeriodComparisonCard({ comparison }: { comparison: PeriodComparison }) {
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const hasPrev = comparison.incomePrev > 0 || comparison.expensePrev > 0;

  const expenseLabel = comparison.expensePct === null
    ? null
    : comparison.expensePct > 0
      ? t('report_expenseUp', { pct: comparison.expensePct })
      : comparison.expensePct < 0
        ? t('report_expenseDown', { pct: Math.abs(comparison.expensePct) })
        : t('report_expenseSame');

  const incomeLabel = comparison.incomePct === null
    ? null
    : comparison.incomePct > 0
      ? t('report_incomeUp', { pct: comparison.incomePct })
      : comparison.incomePct < 0
        ? t('report_incomeDown', { pct: Math.abs(comparison.incomePct) })
        : t('report_incomeSame');

  return (
    <Card style={styles.compareCard}>
      <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
        {t('report_vsPrev')}
      </Text>
      {!hasPrev ? (
        <Text style={[styles.label, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
          {t('report_noPrev')}
        </Text>
      ) : (
        <>
          <View style={styles.comparePills}>
            {expenseLabel && (
              <View style={[styles.comparePill, { backgroundColor: (comparison.expensePct ?? 0) > 0 ? colors.redBg : colors.greenBg }]}>
                {(comparison.expensePct ?? 0) > 0
                  ? <TrendingUp size={14} color={colors.red} />
                  : <TrendingDown size={14} color={colors.green} />}
                <Text style={[styles.comparePillText, { color: (comparison.expensePct ?? 0) > 0 ? colors.red : colors.green, fontFamily: colors.fontBold }]}>
                  {expenseLabel}
                </Text>
              </View>
            )}
            {incomeLabel && (
              <View style={[styles.comparePill, { backgroundColor: (comparison.incomePct ?? 0) >= 0 ? colors.greenBg : colors.redBg }]}>
                {(comparison.incomePct ?? 0) >= 0
                  ? <TrendingUp size={14} color={colors.green} />
                  : <TrendingDown size={14} color={colors.red} />}
                <Text style={[styles.comparePillText, { color: (comparison.incomePct ?? 0) >= 0 ? colors.green : colors.red, fontFamily: colors.fontBold }]}>
                  {incomeLabel}
                </Text>
              </View>
            )}
          </View>
          {comparison.biggestRise && (
            <Text style={[styles.compareMove, { color: colors.red, fontFamily: colors.fontMedium }]}>
              {t('report_biggestRise', { category: comparison.biggestRise.category, amount: formatNumber(comparison.biggestRise.delta) })}
            </Text>
          )}
          {comparison.biggestDrop && (
            <Text style={[styles.compareMove, { color: colors.green, fontFamily: colors.fontMedium }]}>
              {t('report_biggestDrop', { category: comparison.biggestDrop.category, amount: formatNumber(Math.abs(comparison.biggestDrop.delta)) })}
            </Text>
          )}
        </>
      )}
    </Card>
  );
}

/** Executive summary pie chart comparing total Income vs Expense in the selected period. */
function CashFlowRatioCard({
  income,
  expense,
  showAmounts,
  hiddenMask,
  onScrubChange,
}: {
  income: number;
  expense: number;
  showAmounts: boolean;
  hiddenMask: string;
  onScrubChange?: (scrubbing: boolean) => void;
}) {
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const [selectedRatio, setSelectedRatio] = useState<number | null>(null);
  const totalFlow = income + expense;
  if (totalFlow <= 0) return null;
  const inPct = Math.round((income / totalFlow) * 100);
  const outPct = 100 - inPct;
  const savingsRate = income > 0 ? Math.round(((income - expense) / income) * 100) : null;

  return (
    <Card style={styles.chart}>
      <View style={styles.ratioHeader}>
        <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{t('report_cashflowRatio')}</Text>
        {savingsRate !== null && (
          <View style={[styles.ratioPill, { backgroundColor: savingsRate >= 0 ? colors.greenBg : colors.redBg }]}>
            <Text style={[styles.ratioPillText, { color: savingsRate >= 0 ? colors.green : colors.red }]}>
              {savingsRate >= 0 ? t('report_savingsRate', { pct: savingsRate }) : t('report_deficitRate', { pct: Math.abs(savingsRate) })}
            </Text>
          </View>
        )}
      </View>
      <View style={styles.ratioBody}>
        <ChartBloom delay={140} duration={440}>
          <PieChart
            size={94}
            innerRadiusRatio={0}
            interactionMode="tap-and-hold"
            selectedIndex={selectedRatio}
            onChangeSelection={setSelectedRatio}
            onScrubChange={onScrubChange}
            slices={[
              { id: 'income', label: t('common_income'), value: income, color: colors.green },
              { id: 'expense', label: t('common_expense'), value: expense, color: colors.red },
            ]}
          />
        </ChartBloom>
        <View style={styles.ratioLegend}>
          <View style={[styles.ratioRow, selectedRatio === 0 && [styles.ratioRowActive, { backgroundColor: colors.greenBg }]]}>
            <View style={[styles.legendDot, { backgroundColor: colors.green }]} />
            <View style={styles.ratioText}>
              <Text style={[styles.ratioLabel, { color: colors.textSecondary }]}>{t('common_income')}</Text>
              <Text numberOfLines={1} style={[styles.ratioVal, { color: colors.textPrimary }]}>+Rp{showAmounts ? formatNumber(income) : hiddenMask}</Text>
            </View>
            <Text style={[styles.ratioPct, { color: colors.green }]}>{inPct}%</Text>
          </View>
          <View style={[styles.ratioRow, selectedRatio === 1 && [styles.ratioRowActive, { backgroundColor: colors.redBg }]]}>
            <View style={[styles.legendDot, { backgroundColor: colors.red }]} />
            <View style={styles.ratioText}>
              <Text style={[styles.ratioLabel, { color: colors.textSecondary }]}>{t('common_expense')}</Text>
              <Text numberOfLines={1} style={[styles.ratioVal, { color: colors.textPrimary }]}>−Rp{showAmounts ? formatNumber(expense) : hiddenMask}</Text>
            </View>
            <Text style={[styles.ratioPct, { color: colors.red }]}>{outPct}%</Text>
          </View>
        </View>
      </View>
    </Card>
  );
}

/** Interactive pie chart & ranked category breakdown. Tap or drag any wedge to inspect it, or drill down to History. */
function CategoryBreakdown({
  transactions,
  showAmounts,
  hiddenMask,
  onScrubChange,
  onDrillDown,
}: {
  transactions: ReportTransaction[];
  showAmounts: boolean;
  hiddenMask: string;
  onScrubChange?: (scrubbing: boolean) => void;
  onDrillDown: (category: string, kind: 'income' | 'expense') => void;
}) {
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  useCustomCategoryVersion();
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
  const centerTitle = showAmounts ? (activeSlice ? compactFigure(activeSlice.value) : compactFigure(total)) : hiddenMask;
  const centerSubtitle = activeSlice
    ? `${activeSlice.label} · ${total > 0 ? Math.round((activeSlice.value / total) * 100) : 0}%`
    : (kind === 'expense' ? t('common_expense') : t('common_income'));

  return (
    <Card style={styles.chart}>
      <View style={styles.breakHead}>
        <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{t('report_categoryShare')}</Text>
        <View style={[styles.miniSegment, { backgroundColor: colors.bgInput }]}>
          {(['expense', 'income'] as const).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected: kind === value }}
              onPress={() => { tapLight(); setKind(value); setSelected(null); }}
              style={[styles.miniItem, kind === value && { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.miniText, { color: kind === value ? colors.onAccent : colors.textSecondary }]}>{value === 'expense' ? t('tx_expense') : t('tx_income')}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {rows.length ? (
        <>
          <View style={styles.donutRow}>
            <ChartBloom delay={140} duration={440}>
              <PieChart
                size={168}
                innerRadiusRatio={0.54}
                interactionMode="tap-and-hold"
                slices={pieSlices}
                selectedIndex={selected}
                onChangeSelection={setSelected}
                onScrubChange={onScrubChange}
                centerTitle={centerTitle}
                centerSubtitle={centerSubtitle}
              />
            </ChartBloom>
            <Text style={[styles.tapHint, { color: colors.textMuted }]}>Ketuk atau tahan diagram untuk melihat rincian</Text>
          </View>
          {rows.map(([label, entry], idx) => {
            const share = entry.amount / total;
            const color = categoryLook(label, kind).color;
            const isSelected = idx < pieSlices.length && selected === idx;
            return (
              <View key={label} style={[styles.catRowWrap, isSelected && { backgroundColor: colors.bgInput, borderRadius: 14 }]}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { if (idx < pieSlices.length) setSelected((prev) => (prev === idx ? null : idx)); }}
                  style={styles.catRow}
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
                      <Text style={[styles.catValue, { color: colors.textSecondary }]}>Rp{showAmounts ? formatNumber(entry.amount) : hiddenMask}</Text>
                      <Text style={[styles.catCount, { color: colors.textMuted }]}>{t('report_txCount', { n: entry.count })}</Text>
                    </View>
                  </View>
                </Pressable>
                {isSelected && (
                  <View style={styles.drillRow}>
                    <ActionButton size="sm" variant="secondary" label={t('report_drillDown')} onPress={() => onDrillDown(label, kind)} />
                  </View>
                )}
              </View>
            );
          })}
        </>
      ) : (
        <Text style={[styles.label, { color: colors.textSecondary }]}>{t('report_empty')}</Text>
      )}
    </Card>
  );
}

/** Shows transaction volume distribution per wallet when viewing "Semua dompet". */
function WalletBreakdown({
  transactions,
  wallets,
  showAmounts,
  hiddenMask,
}: {
  transactions: ReportTransaction[];
  wallets?: { id: string; name: string; type: string; provider_code: string | null }[];
  showAmounts: boolean;
  hiddenMask: string;
}) {
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const byWallet = new Map<string, { amount: number; count: number }>();
  for (const tx of transactions) {
    const prev = byWallet.get(tx.account) ?? { amount: 0, count: 0 };
    byWallet.set(tx.account, { amount: prev.amount + Math.abs(tx.amount), count: prev.count + 1 });
  }
  const rows = [...byWallet.entries()].sort((a, b) => b[1].amount - a[1].amount);
  if (rows.length < 2) return null;
  const total = rows.reduce((sum, [, entry]) => sum + entry.amount, 0);

  return (
    <Card style={styles.chart}>
      <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary }]}>{t('report_walletActivity')}</Text>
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
                <Text style={[styles.catValue, { color: colors.textSecondary }]}>Rp{showAmounts ? formatNumber(entry.amount) : hiddenMask}</Text>
                <Text style={[styles.catCount, { color: colors.textMuted }]}>{t('report_txCount', { n: entry.count })}</Text>
              </View>
            </View>
          </View>
        );
      })}
    </Card>
  );
}

function CashFlowChart({
  buckets,
  showAmounts,
  hiddenMask,
}: {
  buckets: Awaited<ReturnType<typeof fetchReport>>['buckets'];
  showAmounts: boolean;
  hiddenMask: string;
}) {
  const { colors, formatCurrency, formatNumber } = useTheme();
  const { t } = useLanguage();
  const [activeBucket, setActiveBucket] = useState<number | null>(null);
  const series = [
    { key: 'income', label: t('common_income'), color: colors.green },
    { key: 'expense', label: t('common_expense'), color: colors.red },
  ] as const;
  const max = Math.max(1, ...buckets.flatMap(bucket => [bucket.income, bucket.expense]));
  const height = 140;
  const selected = activeBucket !== null ? buckets[activeBucket] : undefined;

  return (
    <Card style={styles.chart}>
      <View style={styles.ratioHeader}>
        <Text accessibilityRole="header" style={[styles.chartTitle, { color: colors.textPrimary }]}>{t('report_cashflowTrend')}</Text>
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
          <Text style={[styles.bucketPillMeta, { color: colors.green }]}>+Rp{showAmounts ? formatNumber(selected.income) : hiddenMask}</Text>
          <Text style={[styles.bucketPillMeta, { color: colors.red }]}>−Rp{showAmounts ? formatNumber(selected.expense) : hiddenMask}</Text>
        </View>
      )}
      <View style={styles.chartCanvas}>
        {/* Y-axis scale labels & horizontal gridlines */}
        <View style={[styles.yAxis, { height }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.yTick, { color: colors.textMuted }]}>{showAmounts ? compactFigure(max) : '•••'}</Text>
          <Text style={[styles.yTick, { color: colors.textMuted }]}>{showAmounts ? compactFigure(Math.round(max / 2)) : '••'}</Text>
          <Text style={[styles.yTick, { color: colors.textMuted }]}>0</Text>
        </View>
        <View style={styles.barsArea}>
          <View style={[styles.gridLines, { height }]} pointerEvents="none">
            {[0, 0.5, 1].map((pos) => (
              <View key={pos} style={[styles.gridLine, { top: `${pos * 100}%`, borderColor: colors.border }]} />
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.bars}>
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
    </Card>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 24, gap: 12 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pageTitle: { flexShrink: 1, fontSize: 21, fontFamily: fonts.display, letterSpacing: -0.5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 40, paddingHorizontal: 13, paddingVertical: 8, borderRadius: 20, borderWidth: 1, justifyContent: 'center' },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 12.5, fontFamily: fonts.semibold },
  periodNav: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, gap: 4, paddingVertical: 3, paddingHorizontal: 4 },
  periodTitle: { flex: 1, fontSize: 14.5, fontFamily: fonts.semibold, textAlign: 'center' },
  customForm: { padding: 13, gap: 10, borderRadius: 18 },
  dateFields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  dateField: { flex: 1, minWidth: 116, gap: 4 },
  input: { minHeight: 44, padding: 10, borderRadius: 12, borderWidth: 1, fontSize: 13.5, fontFamily: fonts.mono },
  applyButton: { minHeight: 40, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12 },
  disabled: { opacity: 0.55 },
  walletFilter: { gap: 5 },
  walletChips: { flexDirection: 'row', gap: 6, paddingBottom: 2 },
  label: { fontSize: 12.5, fontFamily: fonts.regular },
  noteLabel: { fontFamily: fonts.semibold, fontSize: 12.5 },
  summary: { flexDirection: 'row', gap: 8, marginTop: 10 },
  summaryTile: { flex: 1, minWidth: 0, padding: 9, gap: 2, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.14)' },
  amount: { fontSize: 14.5, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  compareCard: { borderRadius: 18, padding: 13, gap: 8 },
  comparePills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  comparePill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  comparePillText: { fontSize: 12 },
  compareMove: { fontSize: 12.5 },
  chart: { borderRadius: 18, padding: 13, gap: 10 },
  chartTitle: { fontSize: 15, fontFamily: fonts.bold },
  chartRow: { flexDirection: 'row', gap: 12 },
  legend: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  ratioHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ratioPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  ratioPillText: { fontSize: 12, fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  ratioBody: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ratioLegend: { flex: 1, gap: 6, minWidth: 0 },
  ratioRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 10 },
  ratioRowActive: { paddingVertical: 6 },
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
  miniItem: { paddingHorizontal: 14, minHeight: 40, borderRadius: 999, justifyContent: 'center' },
  miniText: { fontSize: 12.5, fontFamily: fonts.bold },
  donutRow: { alignItems: 'center', paddingVertical: 6, gap: 8 },
  tapHint: { fontSize: 11.5, fontFamily: fonts.medium },
  catRowWrap: { padding: 4 },
  catRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6, paddingHorizontal: 6, borderRadius: 14 },
  catRowActive: { paddingVertical: 6 },
  drillRow: { alignItems: 'flex-end', paddingHorizontal: 6, paddingBottom: 4 },
  exportRow: { flexDirection: 'row', gap: 8 },
  wrapScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(14,12,40,0.5)' },
  wrapCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  wrapModal: { width: '100%', maxWidth: 380, padding: 18, gap: 14, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  wrapHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wrapToggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
