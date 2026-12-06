import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowDownLeft, ArrowUpRight, Camera, ChevronDown, ChevronUp, Compass, Eye, EyeOff, Mic, PenLine, Plus, RefreshCw } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ActionButton, Card, InlineNotice, SectionTitle, financeStyles } from '../components/FinanceUI';
import { GradientCard, Nominal } from '../components/Money';
import { CategoryIcon, categoryLook } from '../components/CategoryIcon';
import { Donut } from '../components/Donut';
import type { Slice } from '../components/Donut';
import { PieChart } from '../components/PieChart';
import { WalletBadge } from '../components/WalletNote';
import { resolveProvider } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { dashboardTourKey, useTour } from '../context/TourContext';
import { fonts, radius, size } from '../constants/type';
import { pickWebReceiptImage } from '../lib/capture';
import { fetchAllTransactions, fetchTransactions, fetchWallets, getCachedAllTransactions, getCachedTransactions, getCachedWallets } from '../lib/financeData';
import type { FetchOptions, Transaction, TransactionKind, Wallet } from '../lib/financeData';
import { WALLET_KIND_LABELS, summarizeWallets } from '../lib/walletSummary';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'HomeMain'>;
const dayFormat = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
const monthFormat = new Intl.DateTimeFormat('id-ID', { month: 'long' });

interface HomeData {
  wallets: Wallet[];
  /** Every wallet, archived included, so colour codes stay stable for old transactions. */
  allWallets: Wallet[];
  recent: Transaction[];
  month: Record<TransactionKind, number>;
  /** This month's spending per category name. */
  spending: Record<string, number>;
}

async function fetchMonthTotal(userId: string, options?: FetchOptions): Promise<Pick<HomeData, 'month' | 'spending'>> {
  const now = new Date();
  const rows = await fetchAllTransactions(userId, {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  }, options);
  const month = { income: 0, expense: 0 };
  const spending: Record<string, number> = {};
  for (const row of rows) {
    const type = row.categories?.type;
    if (!type || !Number.isFinite(row.amount)) continue;
    month[type] += row.amount;
    if (type === 'expense') spending[row.categories!.name] = (spending[row.categories!.name] ?? 0) + row.amount;
  }
  return { month, spending };
}

function buildInitialHomeData(userId?: string): HomeData | null {
  if (!userId) return null;
  const now = new Date();
  const wallets = getCachedWallets(userId);
  const recent = getCachedTransactions(userId, {}, 6);
  const monthRows = getCachedAllTransactions(userId, {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  });
  if (!wallets || !recent || !monthRows) return null;
  const month = { income: 0, expense: 0 };
  const spending: Record<string, number> = {};
  for (const row of monthRows) {
    const type = row.categories?.type;
    if (!type || !Number.isFinite(row.amount)) continue;
    month[type] += row.amount;
    if (type === 'expense') spending[row.categories!.name] = (spending[row.categories!.name] ?? 0) + row.amount;
  }
  return { wallets: wallets.filter((w) => !w.archived_at), allWallets: wallets, month, spending, recent: recent.rows };
}

function greeting(date: Date) {
  const hour = date.getHours();
  return hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
}

export default function HomeScreen({ navigation, route }: Props) {
  const { user, profile } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { stepIndex, startTour, registerTarget, registerScroller } = useTour();
  const userId = user?.id;
  const [data, setData] = useState<HomeData | null>(() => buildInitialHomeData(userId));
  const [loading, setLoading] = useState(() => !buildInitialHomeData(userId));
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [showAmounts, setShowAmounts] = useState(true);
  const [showAllWallets, setShowAllWallets] = useState(false);
  const checkedTourFor = useRef<string | null>(null);
  const forceRefreshRef = useRef(false);
  const hasDataRef = useRef(Boolean(data));
  hasDataRef.current = Boolean(data);
  const scrollRef = useRef<ScrollView>(null);
  const sectionY = useRef<Record<string, number>>({});
  const requestedTour = route.params?.tour;

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    const controller = new AbortController();
    const { signal } = controller;
    const force = forceRefreshRef.current;
    forceRefreshRef.current = false;
    if (!hasDataRef.current || force) setLoading(true);
    setError('');
    Promise.all([
      fetchWallets(userId, signal, { force }),
      fetchMonthTotal(userId, { force }),
      fetchTransactions(userId, {}, 6, null, { force }),
    ]).then(([wallets, month, recent]) => {
      if (signal.aborted) return;
      setData({ wallets: wallets.filter((wallet) => !wallet.archived_at), allWallets: wallets, ...month, recent: recent.rows });
    }).catch(() => {
      if (!signal.aborted) setError('Ringkasan belum bisa diperbarui. Periksa koneksi lalu coba lagi.');
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [userId, reload]));

  useEffect(() => {
    if (!userId || !data || checkedTourFor.current === userId) return;
    checkedTourFor.current = userId;
    let active = true;
    AsyncStorage.getItem(dashboardTourKey(userId)).then(
      (seen) => { if (active && seen !== 'true') startTour(); },
      () => {},
    );
    return () => { active = false; };
  }, [userId, data, startTour]);

  useEffect(() => {
    if (requestedTour) startTour();
  }, [requestedTour, startTour]);

  useEffect(() => {
    registerScroller(async (target) => {
      if (target === 'balance') {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        await new Promise((resolve) => setTimeout(resolve, 120));
      } else if (target === 'wallets') {
        scrollRef.current?.scrollTo({ y: Math.max(0, (sectionY.current.wallets ?? 180) - 18), animated: true });
        await new Promise((resolve) => setTimeout(resolve, 120));
      } else if (target === 'quick') {
        scrollRef.current?.scrollTo({ y: Math.max(0, (sectionY.current.quick ?? 360) - 18), animated: true });
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    });
    return () => registerScroller(null);
  }, [registerScroller]);

  const refresh = () => {
    forceRefreshRef.current = true;
    setReload((version) => version + 1);
  };
  const hidden = '••••••';
  const show = (amount: number) => showAmounts ? formatNumber(Math.abs(amount)) : hidden;
  const walletSummary = useMemo(() => (data ? summarizeWallets(data.allWallets) : null), [data]);
  const total = walletSummary?.total ?? 0;
  const name = profile?.name || user?.displayName || '';
  const firstName = name.trim() ? name.trim().split(/\s+/)[0] : '';
  const capture = async (mode: 'voice' | 'receipt') => {
    if (mode === 'receipt' && Platform.OS === 'web') {
      const receipt = await pickWebReceiptImage().catch(() => null);
      if (!receipt) return;
      navigation.push('TransactionForm', { capture: 'receipt', receipt, at: Date.now() });
      return;
    }
    navigation.push('TransactionForm', { capture: mode, at: Date.now() });
  };
  const now = new Date();

  const header = (
    <View style={styles.top}>
      <View style={[styles.avatar, { backgroundColor: colors.accentSoft }]}>
        <Text style={[styles.avatarText, { color: colors.accent }]}>{(firstName || user?.email || 'U').slice(0, 1).toUpperCase()}</Text>
      </View>
      <View style={styles.hello}>
        <Text style={[styles.greet, { color: colors.textSecondary }]}>{greeting(now)}{firstName ? ',' : ''}</Text>
        <Text numberOfLines={1} style={[styles.name, { color: colors.textPrimary }]}>{firstName || dayFormat.format(now)}</Text>
      </View>
      {data && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Panduan fitur Beranda"
          onPress={startTour}
          style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.bgInput : colors.bgCard }]}
        >
          <Compass size={19} color={colors.accent} />
        </Pressable>
      )}
      {Platform.OS === 'web' && data && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={loading ? 'Memperbarui data' : 'Perbarui data'}
          disabled={loading}
          onPress={refresh}
          style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.bgInput : colors.bgCard }]}
        >
          <RefreshCw size={19} color={colors.textPrimary} />
        </Pressable>
      )}
    </View>
  );

  const balance = data && (
    <GradientCard>
      <View style={styles.balanceHead}>
        <Text style={[styles.balanceLabel, { color: colors.noteSoft }]}>Total saldo · {data.wallets.length} dompet</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showAmounts ? 'Sembunyikan nominal' : 'Tampilkan nominal'}
          onPress={() => setShowAmounts(!showAmounts)}
          hitSlop={10}
          style={styles.eye}
        >
          {showAmounts ? <Eye size={18} color={colors.noteInk} /> : <EyeOff size={18} color={colors.noteInk} />}
        </Pressable>
      </View>
      <Nominal
        value={showAmounts ? formatNumber(Math.abs(total)) : hidden}
        sign={total < 0 ? '−' : undefined}
        color={colors.noteInk}
        label={showAmounts ? `Total saldo ${total < 0 ? 'minus ' : ''}${formatNumber(Math.abs(total))} rupiah` : 'Total saldo disembunyikan'}
      />
      <View style={styles.flow}>
        {flowCell(ArrowDownLeft, `Masuk ${monthFormat.format(now)}`, `+${show(data.month.income)}`)}
        {flowCell(ArrowUpRight, `Keluar ${monthFormat.format(now)}`, `−${show(data.month.expense)}`)}
      </View>
    </GradientCard>
  );

  function flowCell(Icon: LucideIcon, label: string, value: string) {
    return (
      <View style={styles.flowCell}>
        <View style={styles.flowIcon}><Icon size={16} color={colors.noteInk} strokeWidth={2.4} /></View>
        <View style={styles.flowText}>
          <Text numberOfLines={1} style={[styles.flowLabel, { color: colors.noteSoft }]}>{label}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.flowValue, { color: colors.noteInk }]}>{value}</Text>
        </View>
      </View>
    );
  }

  const quick = (mode: 'voice' | 'receipt', Icon: LucideIcon, title: string, hint: string, gradient: readonly [string, string]) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={() => void capture(mode)}
      style={({ pressed }) => [styles.quickWrap, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      <Card style={styles.quick}>
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickIcon}>
          <Icon size={22} color="#FFFFFF" strokeWidth={2.2} />
        </LinearGradient>
        <View style={styles.quickText}>
          <Text style={[styles.quickTitle, { color: colors.textPrimary }]}>{title}</Text>
          <Text numberOfLines={1} style={[styles.quickHint, { color: colors.textSecondary }]}>{hint}</Text>
        </View>
      </Card>
    </Pressable>
  );

  const slices: Slice[] = useMemo(() => {
    if (!data) return [];
    const sorted = Object.entries(data.spending).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 4).map(([label, value]) => ({ label, value, color: categoryLook(label, 'expense').color }));
    const rest = sorted.slice(4).reduce((sum, [, value]) => sum + value, 0);
    return rest > 0 ? [...top, { label: 'Lainnya', value: rest, color: '#94A3B8' }] : top;
  }, [data]);

  const spending = data && data.month.expense > 0 && (
    <View style={styles.section}>
      <SectionTitle title={`Pengeluaran ${monthFormat.format(now)}`} action="Laporan" onAction={() => navigation.getParent()?.navigate('Laporan')} />
      <Card style={styles.spendCard}>
        <Donut slices={slices} center={showAmounts ? compact(data.month.expense) : '••••'} caption="Total keluar" />
        <View style={styles.legend}>
          {slices.map((slice) => (
            <View key={slice.label} style={styles.legendRow} accessible accessibilityLabel={`${slice.label} ${Math.round((slice.value / data.month.expense) * 100)} persen`}>
              <View style={[styles.legendDot, { backgroundColor: slice.color }]} />
              <Text numberOfLines={1} style={[styles.legendLabel, { color: colors.textSecondary }]}>{slice.label}</Text>
              <Text style={[styles.legendValue, { color: colors.textPrimary }]}>{Math.round((slice.value / data.month.expense) * 100)}%</Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );

  const visibleWallets = useMemo(
    () => (walletSummary ? (showAllWallets ? walletSummary.items : walletSummary.items.slice(0, 4)) : []),
    [walletSummary, showAllWallets],
  );

  const walletPieSlices = useMemo(
    () => (walletSummary
      ? walletSummary.segments.map((seg) => ({
        id: seg.wallet.id,
        label: seg.wallet.name,
        value: seg.balance,
        color: walletColor(seg.colorIndex),
      }))
      : []),
    [walletSummary],
  );

  const walletBreakdown = data && walletSummary && (
    <View style={styles.section}>
      <SectionTitle title="Posisi saldo" action={data.wallets.length ? 'Kelola' : undefined} onAction={() => navigation.navigate('Accounts')} />
      {data.wallets.length ? (
        <View ref={(node) => registerTarget('wallets', node)} collapsable={false}>
          <Card padded={false} style={styles.listCard}>
            {walletPieSlices.length > 0 && (
              <View style={[styles.walletPieRow, { borderBottomColor: colors.border }]}>
                <PieChart
                  slices={walletPieSlices}
                  size={84}
                  innerRadiusRatio={0.55}
                  centerTitle={String(data.wallets.length)}
                  centerSubtitle="dompet"
                />
                <View style={styles.walletLegend}>
                  {(walletSummary.byType.length > 1
                    ? walletSummary.byType.map((group, idx) => ({
                      key: group.type,
                      label: group.label,
                      value: group.balance,
                      share: group.share,
                      color: walletColor(idx),
                    }))
                    : walletSummary.segments.slice(0, 3).map((seg) => ({
                      key: seg.wallet.id,
                      label: seg.wallet.name,
                      value: seg.balance,
                      share: seg.share,
                      color: walletColor(seg.colorIndex),
                    }))
                  ).map((entry) => (
                    <View key={entry.key} style={styles.walletLegendRow}>
                      <View style={[styles.walletLegendDot, { backgroundColor: entry.color }]} />
                      <Text numberOfLines={1} style={[styles.walletLegendLabel, { color: colors.textSecondary }]}>
                        {entry.label}
                      </Text>
                      <Text numberOfLines={1} style={[styles.walletLegendVal, { color: colors.textPrimary }]}>
                        {showAmounts ? `Rp${formatNumber(Math.abs(entry.value))}` : `Rp${hidden}`}
                      </Text>
                      {showAmounts && walletSummary.positiveTotal > 0 && (
                        <Text style={[styles.walletLegendPct, { color: colors.textMuted }]}>{entry.share}%</Text>
                      )}
                    </View>
                  ))}
                </View>
              </View>
            )}

            {visibleWallets.map(({ wallet, colorIndex, balance: bal, share }, index) => {
              const provider = resolveProvider(wallet.provider_code, wallet.name);
              const baseKind = WALLET_KIND_LABELS[wallet.type] ?? 'Dompet';
              const kindText = provider?.region === 'intl' && provider.country && provider.country !== 'Global'
                ? `${baseKind} · ${provider.country}`
                : baseKind;
              const amountText = showAmounts
                ? `${bal < 0 ? '−' : ''}Rp${formatNumber(Math.abs(bal))}`
                : `Rp${hidden}`;
              const shareText = showAmounts
                ? (bal < 0 ? 'Neg' : walletSummary.positiveTotal > 0 ? `${share}%` : '')
                : '';
              return (
                <Pressable
                  key={wallet.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${wallet.name}, ${kindText}, saldo ${amountText}`}
                  onPress={() => navigation.navigate('Accounts')}
                  style={({ pressed }) => [
                    styles.compactWalletRow,
                    (index > 0 || walletPieSlices.length > 0) && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    pressed && { backgroundColor: colors.bgInput },
                  ]}
                >
                  <WalletBadge type={wallet.type} color={walletColor(colorIndex)} providerCode={wallet.provider_code} walletName={wallet.name} size={28} />
                  <View style={styles.compactWalletText}>
                    <Text numberOfLines={1} style={[styles.compactWalletName, { color: colors.textPrimary }]}>{wallet.name}</Text>
                    <Text numberOfLines={1} style={[styles.compactWalletKind, { color: colors.textSecondary }]}>{kindText}</Text>
                  </View>
                  <View style={styles.compactWalletRight}>
                    <Text numberOfLines={1} style={[styles.compactWalletAmount, { color: colors.textPrimary }]}>{amountText}</Text>
                    {!!shareText && (
                      <View style={[styles.sharePill, { backgroundColor: bal < 0 ? colors.redBg : colors.bgInput }]}>
                        <Text style={[styles.sharePillText, { color: bal < 0 ? colors.red : colors.textSecondary }]}>{shareText}</Text>
                      </View>
                    )}
                  </View>
                </Pressable>
              );
            })}

            <View style={[styles.walletFooter, { borderTopColor: colors.border }]}>
              {walletSummary.items.length > 4 && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowAllWallets((current) => !current)}
                  style={({ pressed }) => [styles.footerAction, pressed && { backgroundColor: colors.bgInput }]}
                >
                  {showAllWallets ? <ChevronUp size={15} color={colors.accent} /> : <ChevronDown size={15} color={colors.accent} />}
                  <Text style={[styles.footerActionText, { color: colors.accent }]}>
                    {showAllWallets ? 'Ringkas' : `Semua (${walletSummary.items.length})`}
                  </Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => navigation.navigate('Accounts')}
                style={({ pressed }) => [styles.footerAction, pressed && { backgroundColor: colors.bgInput }]}
              >
                <Plus size={15} color={colors.accent} />
                <Text style={[styles.footerActionText, { color: colors.accent }]}>Tambah dompet</Text>
              </Pressable>
            </View>
          </Card>
        </View>
      ) : (
        <View ref={(node) => registerTarget('wallets', node)} collapsable={false}>
          <Card style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Belum ada dompet aktif</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
              Tambahkan rekening bank, e-wallet, atau tunai agar Anda selalu tahu uang tersimpan di mana.
            </Text>
            <ActionButton label="Buat dompet pertama" variant="secondary" onPress={() => navigation.navigate('Accounts')} icon={<Plus size={17} color={colors.textPrimary} />} />
          </Card>
        </View>
      )}
    </View>
  );

  const recentItems = data ? data.recent.slice(0, 5) : [];

  const activity = data && (
    <View style={styles.section}>
      <SectionTitle title="Transaksi terbaru" action={data.recent.length ? 'Lihat semua' : undefined} onAction={() => navigation.navigate('TransactionsList')} />
      {recentItems.length ? (
        <Card padded={false} style={styles.listCard}>
          {recentItems.map((item, index) => {
            const date = item.transaction_date ? new Date(item.transaction_date) : null;
            const type = item.categories?.type;
            const amount = Number(item.amount);
            const title = (showAmounts && item.notes) || item.categories?.name || 'Transaksi';
            const meta = [item.categories?.name !== title ? item.categories?.name : null, item.accounts?.name, date && !Number.isNaN(date.getTime()) ? shortDateFormat.format(date) : null].filter(Boolean).join(' · ');
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${title}, ${type === 'income' ? 'pemasukan' : 'pengeluaran'} ${showAmounts ? formatNumber(amount) + ' rupiah' : 'disembunyikan'}, ${meta}. Ketuk untuk mengubah.`}
                onPress={() => navigation.push('TransactionForm', { transactionId: item.id })}
                style={({ pressed }) => [styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, pressed && { backgroundColor: colors.bgInput }]}
              >
                <CategoryIcon name={item.categories?.name} type={type} size={34} />
                <View style={styles.rowText}>
                  <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.textPrimary }]}>{title}</Text>
                  <Text numberOfLines={1} style={[styles.rowMeta, { color: colors.textSecondary }]}>{meta}</Text>
                </View>
                <Text style={[styles.rowAmount, { color: type === 'income' ? colors.green : colors.red }]}>
                  {type === 'income' ? '+' : '−'}{show(amount)}
                </Text>
              </Pressable>
            );
          })}
        </Card>
      ) : (
        <Card style={styles.empty}>
          <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Catat yang barusan Anda bayar</Text>
          <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
            Ucapkan “makan siang 25 ribu pakai tunai”, atau foto struk belanja. UangQ mengisi formulirnya, Anda tinggal memeriksa.
          </Text>
          <ActionButton label="Ketik manual" variant="secondary" onPress={() => navigation.push('TransactionForm', { capture: 'manual', at: Date.now() })} icon={<PenLine size={17} color={colors.textPrimary} />} />
        </Card>
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgPrimary }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, stepIndex !== null && styles.tourPadding]}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {header}
        {!!error && <InlineNotice message={error} onRetry={refresh} />}
        {loading && !data && (
          <View style={styles.loading}><ActivityIndicator accessibilityLabel="Memuat Beranda" color={colors.accent} /></View>
        )}
        {data && (
          <>
            <View ref={(node) => registerTarget('balance', node)} collapsable={false}>
              {balance}
            </View>
            <View
              onLayout={(event) => { sectionY.current.wallets = event.nativeEvent.layout.y; }}
            >
              {walletBreakdown}
            </View>
            <View
              ref={(node) => registerTarget('quick', node)}
              collapsable={false}
              style={styles.quickRow}
              onLayout={(event) => { sectionY.current.quick = event.nativeEvent.layout.y; }}
            >
              {quick('voice', Mic, 'Rekam suara', 'Ucapkan saja', [colors.gradient[0], colors.gradient[2]])}
              {quick('receipt', Camera, 'Foto struk', 'Dari nota belanja', ['#047857', '#0F766E'])}
            </View>
            {activity}
            {spending}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

/** "1,2 jt" style figure for the chart centre, where a full amount would not fit. */
function compact(amount: number) {
  const format = (value: number) => value.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (amount >= 1e9) return `Rp${format(amount / 1e9)} M`;
  if (amount >= 1e6) return `Rp${format(amount / 1e6)} jt`;
  if (amount >= 1e3) return `Rp${format(amount / 1e3)} rb`;
  return `Rp${format(amount)}`;
}

const styles = StyleSheet.create({
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 32, gap: 20 },
  tourPadding: { paddingBottom: 320 },
  top: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.display, fontSize: 18 },
  hello: { flex: 1, minWidth: 0 },
  greet: { fontFamily: fonts.medium, fontSize: size.small },
  name: { fontFamily: fonts.display, fontSize: 21, letterSpacing: -0.4 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  loading: { minHeight: 240, alignItems: 'center', justifyContent: 'center' },
  balanceHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { fontFamily: fonts.semibold, fontSize: size.small },
  eye: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  flow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  flowCell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)', minWidth: 0 },
  flowIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  flowText: { flex: 1, minWidth: 0 },
  flowLabel: { fontFamily: fonts.medium, fontSize: 11 },
  flowValue: { fontFamily: fonts.bold, fontSize: 14.5, fontVariant: ['tabular-nums'] },
  quickRow: { flexDirection: 'row', gap: 12 },
  quickWrap: { flex: 1 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  quickIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  quickText: { flex: 1, minWidth: 0 },
  quickTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  quickHint: { fontFamily: fonts.regular, fontSize: 11.5 },
  section: { gap: 10 },
  listCard: { overflow: 'hidden' },
  spendCard: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  legend: { flex: 1, gap: 9, minWidth: 0 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 13 },
  legendValue: { fontFamily: fonts.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
  walletPieRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  walletLegend: { flex: 1, gap: 5, minWidth: 0 },
  walletLegendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  walletLegendDot: { width: 8, height: 8, borderRadius: 4 },
  walletLegendLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 12 },
  walletLegendVal: { fontFamily: fonts.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  walletLegendPct: { fontFamily: fonts.semibold, fontSize: 11, fontVariant: ['tabular-nums'], minWidth: 28, textAlign: 'right' },
  compactWalletRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 7, minHeight: 44 },
  compactWalletText: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  compactWalletName: { fontFamily: fonts.semibold, fontSize: 13, flexShrink: 1 },
  compactWalletKind: { fontFamily: fonts.regular, fontSize: 11 },
  compactWalletRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  compactWalletAmount: { fontFamily: fonts.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
  sharePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.chip },
  sharePillText: { fontFamily: fonts.bold, fontSize: 10.5, fontVariant: ['tabular-nums'] },
  walletFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderTopWidth: StyleSheet.hairlineWidth, minHeight: 40 },
  footerAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 40 },
  footerActionText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 50, paddingVertical: 8 },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 13.5 },
  rowMeta: { fontFamily: fonts.regular, fontSize: 11.5 },
  rowAmount: { fontFamily: fonts.bold, fontSize: 13.5, fontVariant: ['tabular-nums'] },
  empty: { gap: 10 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 17, letterSpacing: -0.2 },
});
