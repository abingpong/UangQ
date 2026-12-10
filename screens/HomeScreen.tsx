import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BellRing, Camera, ChevronDown, ChevronRight, ChevronUp, Clock, Compass, Eye, EyeOff, HandCoins, Mic, PenLine, PiggyBank, Plus, RefreshCw, Repeat, Sparkles, Target, TriangleAlert, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ActionButton, Card, InlineNotice, SectionTitle, financeStyles, surfaceWebStyle } from '../components/FinanceUI';
import { GradientCard, Nominal } from '../components/Money';
import { ChartBloom, Entrance, ScrambleText } from '../components/RevealMotion';
import { HomeSkeleton } from '../components/Skeleton';
import { SketchDivider } from '../components/SketchFrame';
import { CategoryIcon, categoryLook } from '../components/CategoryIcon';
import { Donut } from '../components/Donut';
import type { Slice } from '../components/Donut';
import { PieChart } from '../components/PieChart';
import { WalletBadge } from '../components/WalletNote';
import { resolveProvider } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrivacy } from '../context/PrivacyContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import type { ThemeColors } from '../context/ThemeContext';
import { dashboardTourKey, useTour } from '../context/TourContext';
import { fonts, radius, size } from '../constants/type';
import { pickWebReceiptImage } from '../lib/capture';
import { fetchAllTransactions, fetchTransactions, fetchWallets, getCachedAllTransactions, getCachedTransactions, getCachedWallets } from '../lib/financeData';
import { useCustomCategoryVersion } from '../lib/customCategoryRegistry';
import { tapLight } from '../lib/haptics';
import { DEFAULT_REMINDER_CONFIG, shouldShowDailyReminder } from '../lib/reminders';
import type { ReminderConfig } from '../lib/reminders';
import { fetchTransferFees, fetchBudgets, fetchDebts, fetchRecurring } from '../lib/toolsData';
import type { FetchOptions, Transaction, TransactionKind, Wallet } from '../lib/financeData';
import { localDateKey } from '../lib/transactionInput';
import { buildSmartAlerts, computeSafeToSpend } from '../lib/uxHelpers';
import type { SafeToSpendInsight, SmartAlert } from '../lib/uxHelpers';
import { WALLET_KIND_LABELS, summarizeWallets } from '../lib/walletSummary';
import type { WalletLocationItem } from '../lib/walletSummary';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

const WalletPieLegend = memo(function WalletPieLegend({
  segments,
  selectedSegment,
  selectedColor,
  showAmounts,
  positiveTotal,
  formatNumber,
  hidden,
  colors,
}: {
  segments: readonly WalletLocationItem<Wallet>[];
  selectedSegment: WalletLocationItem<Wallet> | null;
  selectedColor: string | null;
  showAmounts: boolean;
  positiveTotal: number;
  formatNumber: (amount: number) => string;
  hidden: string;
  colors: ThemeColors;
}) {
  const nativeDriver = Platform.OS !== 'web';
  const revealAnim = useRef(new Animated.Value(0)).current;
  const switchAnim = useRef(new Animated.Value(1)).current;
  const lastRef = useRef<{ item: WalletLocationItem<Wallet>; color: string } | null>(null);
  if (selectedSegment && selectedColor) {
    lastRef.current = { item: selectedSegment, color: selectedColor };
  }
  const activeId = selectedSegment?.wallet.id ?? null;

  useEffect(() => {
    if (selectedSegment) {
      Animated.spring(revealAnim, {
        toValue: 1,
        damping: 18,
        stiffness: 240,
        useNativeDriver: nativeDriver,
      }).start();
    } else {
      Animated.timing(revealAnim, {
        toValue: 0,
        duration: 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: nativeDriver,
      }).start();
    }
  }, [Boolean(selectedSegment), revealAnim, nativeDriver]);

  useEffect(() => {
    if (!activeId) return;
    switchAnim.setValue(0);
    Animated.timing(switchAnim, {
      toValue: 1,
      duration: 150,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [activeId, switchAnim, nativeDriver]);

  const shown = selectedSegment && selectedColor
    ? { item: selectedSegment, color: selectedColor }
    : lastRef.current;

  return (
    <View style={styles.walletLegendStage}>
      <Animated.View
        pointerEvents={selectedSegment ? 'none' : 'auto'}
        style={[
          styles.walletLegend,
          {
            opacity: revealAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.06] }),
            transform: [{ scale: revealAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] }) }],
          },
        ]}
      >
        {segments.slice(0, 3).map((seg) => (
          <View key={seg.wallet.id} style={styles.walletLegendRow}>
            <View style={[styles.walletLegendDot, { backgroundColor: walletColor(seg.colorIndex) }]} />
            <Text numberOfLines={1} style={[styles.walletLegendLabel, { color: colors.textSecondary }]}>
              {seg.wallet.name}
            </Text>
            <Text numberOfLines={1} style={[styles.walletLegendVal, { color: colors.textPrimary }]}>
              {showAmounts ? `Rp${formatNumber(Math.abs(seg.balance))}` : `Rp${hidden}`}
            </Text>
            {showAmounts && positiveTotal > 0 && (
              <Text style={[styles.walletLegendPct, { color: colors.textMuted }]}>{seg.share}%</Text>
            )}
          </View>
        ))}
        <Text numberOfLines={1} style={[styles.pieHint, { color: colors.textMuted }]}>
          Tahan & geser warna diagram
        </Text>
      </Animated.View>

      {shown && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.spotlightOverlay,
            {
              opacity: revealAnim,
              transform: [
                { translateY: revealAnim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) },
                { scale: revealAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
              ],
            },
          ]}
        >
          <View style={[styles.spotlightBox, { backgroundColor: colors.bgInput, borderColor: shown.color }]}>
            <Animated.View
              style={[
                styles.spotlightInner,
                {
                  opacity: switchAnim.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] }),
                  transform: [{ translateY: switchAnim.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }],
                },
              ]}
            >
              <View style={styles.spotlightHead}>
                <View style={[styles.walletLegendDot, { backgroundColor: shown.color }]} />
                <WalletBadge
                  type={shown.item.wallet.type}
                  color={shown.color}
                  providerCode={shown.item.wallet.provider_code}
                  walletName={shown.item.wallet.name}
                  size={24}
                />
                <Text numberOfLines={1} style={[styles.spotlightName, { color: colors.textPrimary }]}>
                  {shown.item.wallet.name}
                </Text>
              </View>
              <View style={styles.spotlightMeta}>
                <Text numberOfLines={1} style={[styles.spotlightVal, { color: colors.textPrimary }]}>
                  {showAmounts ? `Rp${formatNumber(shown.item.balance)}` : `Rp${hidden}`}
                </Text>
                <View style={[styles.sharePill, { backgroundColor: colors.bgCard }]}>
                  <Text style={[styles.sharePillText, { color: shown.color }]}>
                    {shown.item.share}% · {WALLET_KIND_LABELS[shown.item.wallet.type] ?? 'Dompet'}
                  </Text>
                </View>
              </View>
              <Text numberOfLines={1} style={[styles.pieHint, { color: colors.textMuted }]}>
                Geser untuk lihat dompet lain
              </Text>
            </Animated.View>
          </View>
        </Animated.View>
      )}
    </View>
  );
});

const CompactWalletRow = memo(function CompactWalletRow({
  wallet,
  kindText,
  amountText,
  shareText,
  bal,
  segColor,
  hasTopBorder,
  highlighted,
  colors,
  onPress,
}: {
  wallet: Wallet;
  kindText: string;
  amountText: string;
  shareText: string;
  bal: number;
  segColor: string;
  hasTopBorder: boolean;
  highlighted: boolean;
  colors: ThemeColors;
  onPress: () => void;
}) {
  const nativeDriver = Platform.OS !== 'web';
  const highlightAnim = useRef(new Animated.Value(highlighted ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(highlightAnim, {
      toValue: highlighted ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [highlighted, highlightAnim, nativeDriver]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${wallet.name}, ${kindText}, saldo ${amountText}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.compactWalletRow,
        hasTopBorder && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
        pressed && { backgroundColor: colors.bgInput },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.rowHighlightBg,
          { backgroundColor: colors.accentSoft, opacity: highlightAnim },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.rowAccentPill,
          {
            backgroundColor: segColor,
            opacity: highlightAnim,
            transform: [{ scaleY: highlightAnim.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
          },
        ]}
      />
      <WalletBadge type={wallet.type} color={segColor} providerCode={wallet.provider_code} walletName={wallet.name} size={28} />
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
});

type Props = NativeStackScreenProps<HomeStackParamList, 'HomeMain'>;
const REMINDER_KEY = 'uangq_reminder_config';

interface HomeData {
  wallets: Wallet[];
  /** Every wallet, archived included, so colour codes stay stable for old transactions. */
  allWallets: Wallet[];
  recent: Transaction[];
  month: Record<TransactionKind, number>;
  /** This month's spending per category name. */
  spending: Record<string, number>;
  alerts: SmartAlert[];
  safeToSpend: SafeToSpendInsight | null;
}

async function fetchMonthTotal(userId: string, options?: FetchOptions): Promise<Pick<HomeData, 'month' | 'spending'>> {
  const now = new Date();
  const range = {
    from: new Date(now.getFullYear(), now.getMonth(), 1),
    to: new Date(now.getFullYear(), now.getMonth() + 1, 1),
  };
  const [rows, fees] = await Promise.all([
    fetchAllTransactions(userId, range, options),
    // Transfer admin fees count as spending; never let them block the summary.
    fetchTransferFees(userId, range).catch(() => [] as Transaction[]),
  ]);
  const month = { income: 0, expense: 0 };
  const spending: Record<string, number> = {};
  for (const row of [...rows, ...fees]) {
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
  return { wallets: wallets.filter((w) => !w.archived_at), allWallets: wallets, month, spending, recent: recent.rows, alerts: [], safeToSpend: null };
}

function greetingKey(date: Date): 'home_greetingMorning' | 'home_greetingAfternoon' | 'home_greetingEvening' | 'home_greetingNight' {
  const hour = date.getHours();
  if (hour < 11) return 'home_greetingMorning';
  if (hour < 15) return 'home_greetingAfternoon';
  if (hour < 18) return 'home_greetingEvening';
  return 'home_greetingNight';
}

export default function HomeScreen({ navigation, route }: Props) {
  const { user, profile } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { language, locale, t } = useLanguage();
  const { showAmounts, toggleShowAmounts, hiddenMask } = usePrivacy();
  useCustomCategoryVersion();
  const { stepIndex, startTour, registerTarget, registerScroller } = useTour();
  const userId = user?.id;
  const [data, setData] = useState<HomeData | null>(() => buildInitialHomeData(userId));
  const [loading, setLoading] = useState(() => !buildInitialHomeData(userId));
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [showAllWallets, setShowAllWallets] = useState(false);
  const [selectedWalletIdx, setSelectedWalletIdx] = useState<number | null>(null);
  const [detailWallet, setDetailWallet] = useState<WalletLocationItem<Wallet> | null>(null);
  const [reminderConfig, setReminderConfig] = useState<ReminderConfig>(DEFAULT_REMINDER_CONFIG);
  const [scrubbingPie, setScrubbingPie] = useState(false);
  const [revealNonce, setRevealNonce] = useState(0);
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
      fetchBudgets(userId).catch(() => []),
      fetchDebts(userId).catch(() => []),
      fetchRecurring(userId).catch(() => []),
    ]).then(([wallets, month, recent, budgets, debts, recurring]) => {
      if (signal.aborted) return;
      const alerts = buildSmartAlerts({ budgets, spending: month.spending, debts, recurring, nowMs: Date.now() });
      const safeToSpend = computeSafeToSpend({
        budgets,
        spending: month.spending,
        monthIncome: month.month.income,
        monthExpense: month.month.expense,
      });
      setData({ wallets: wallets.filter((wallet) => !wallet.archived_at), allWallets: wallets, ...month, recent: recent.rows, alerts, safeToSpend });
    }).catch(() => {
      if (!signal.aborted) setError('Ringkasan belum bisa diperbarui. Periksa koneksi lalu coba lagi.');
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [userId, reload]));

  useFocusEffect(useCallback(() => {
    let active = true;
    AsyncStorage.getItem(REMINDER_KEY).then((raw) => {
      if (!active || !raw) return;
      try {
        const parsed = JSON.parse(raw) as Partial<ReminderConfig>;
        if (typeof parsed.enabled === 'boolean' && typeof parsed.time === 'string') {
          setReminderConfig({ enabled: parsed.enabled, time: parsed.time });
        }
      } catch {
        // Ignore corrupt config.
      }
    }).catch(() => {});
    return () => { active = false; };
  }, []));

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
    tapLight();
    forceRefreshRef.current = true;
    setRevealNonce((n) => n + 1);
    setReload((version) => version + 1);
  };
  const handleToggleAmounts = () => {
    if (!showAmounts) setRevealNonce((n) => n + 1);
    toggleShowAmounts();
  };
  const hidden = hiddenMask;
  const show = (amount: number) => showAmounts ? formatNumber(Math.abs(amount)) : hidden;
  const revealKey = `${userId ?? 'anon'}-${revealNonce}`;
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

  const localizedDay = useMemo(() => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'short' }), [locale]);
  const localizedMonth = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'short' }), [locale]);
  const localizedShortDate = useMemo(() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }), [locale]);

  const header = (
    <Entrance delay={0} distance={-10} duration={360} playKey={userId}>
      <View style={styles.top}>
        <View style={[
          styles.avatar,
          {
            backgroundColor: colors.sketchInk ? (colors.noteHighlight ?? '#FCE96A') : colors.accentSoft,
            borderColor: colors.sketchInk ? colors.ink : colors.surfaceBorder,
            borderWidth: colors.sketchInk ? 1.75 : colors.surfaceBorderWidth >= 2 ? 2 : 0,
          },
        ]}
        >
          <Text style={[styles.avatarText, { color: colors.sketchInk ? '#1F1D1A' : colors.accent, fontFamily: colors.fontDisplay }]}>{(firstName || user?.email || 'U').slice(0, 1).toUpperCase()}</Text>
        </View>
        <View style={styles.hello}>
          <Text style={[styles.greet, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>{`${t(greetingKey(now))}${firstName ? ',' : ''}`}</Text>
          <Text numberOfLines={1} style={[styles.name, { color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>{firstName ? (language === 'id' ? firstName : t('home_greeting', { name: firstName })) : localizedDay.format(now)}</Text>
        </View>
        {data && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('account_tourTitle')}
            hitSlop={4}
            onPress={() => { tapLight(); startTour(); }}
            style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.bgInput : colors.bgCard, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]}
          >
            <Compass size={17} color={colors.accent} />
          </Pressable>
        )}
        {Platform.OS === 'web' && data && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={loading ? t('common_processing') : t('common_retry')}
            hitSlop={4}
            disabled={loading}
            onPress={refresh}
            style={({ pressed }) => [styles.iconButton, { backgroundColor: pressed ? colors.bgInput : colors.bgCard, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]}
          >
            <RefreshCw size={17} color={colors.textPrimary} />
          </Pressable>
        )}
      </View>
    </Entrance>
  );

  const balance = data && (
    <Entrance delay={60} distance={20} scaleFrom={0.96} duration={460} playKey={userId}>
      <GradientCard waveKey={revealKey}>
        <View style={styles.balanceHead}>
          <Text style={[styles.balanceLabel, { color: colors.noteSoft, fontFamily: colors.fontSemibold }]}>{t('home_totalBalance')} · {data.wallets.length}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showAmounts ? t('home_hideAmounts') : t('home_showAmounts')}
            onPress={handleToggleAmounts}
            hitSlop={10}
            style={[
              styles.eye,
              {
                backgroundColor: colors.noteTileBg,
                borderColor: colors.noteTileBorder,
                borderWidth: colors.sketchInk ? 1.4 : 0,
              },
            ]}
          >
            {showAmounts ? <Eye size={18} color={colors.noteInk} /> : <EyeOff size={18} color={colors.noteInk} />}
          </Pressable>
        </View>
        <Nominal
          value={showAmounts ? formatNumber(Math.abs(total)) : hidden}
          sign={total < 0 ? '−' : undefined}
          color={colors.noteInk}
          highlight
          scramble={showAmounts}
          scrambleKey={`${revealKey}-${total}`}
          scrambleDelay={140}
          scrambleDuration={900}
          label={showAmounts ? `${t('home_totalBalance')} ${total < 0 ? 'minus ' : ''}${formatNumber(Math.abs(total))}` : t('home_totalBalance')}
        />
        {colors.sketchInk && <SketchDivider color={colors.border} />}
        <View style={styles.flow}>
          {flowCell(ArrowDownLeft, `${t('home_in')} · ${localizedMonth.format(now)}`, `+${show(data.month.income)}`)}
          {flowCell(ArrowUpRight, `${t('home_out')} · ${localizedMonth.format(now)}`, `−${show(data.month.expense)}`)}
        </View>
      </GradientCard>
    </Entrance>
  );

  function flowCell(Icon: LucideIcon, label: string, value: string) {
    return (
      <View
        style={[
          styles.flowCell,
          {
            backgroundColor: colors.noteTileBg,
            borderColor: colors.noteTileBorder,
            borderWidth: colors.sketchInk ? 1.25 : 0,
          },
        ]}
      >
        <View
          style={[
            styles.flowIcon,
            {
              backgroundColor: colors.sketchInk ? (colors.noteHighlight ?? '#FCE96A') : 'rgba(255,255,255,0.2)',
              borderColor: colors.sketchInk ? colors.ink : 'transparent',
              borderWidth: colors.sketchInk ? 1.2 : 0,
            },
          ]}
        >
          <Icon size={16} color={colors.sketchInk ? '#1F1D1A' : colors.noteInk} strokeWidth={2.4} />
        </View>
        <View style={styles.flowText}>
          <Text numberOfLines={1} style={[styles.flowLabel, { color: colors.noteSoft, fontFamily: colors.fontMedium }]}>{label}</Text>
          <ScrambleText
            text={value}
            active={showAmounts}
            triggerKey={`${revealKey}-${label}-${value}`}
            delay={240}
            duration={680}
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.flowValue, { color: colors.noteInk, fontFamily: colors.fontBold }]}
          />
        </View>
      </View>
    );
  }

  const quick = (mode: 'voice' | 'receipt', Icon: LucideIcon, title: string, hint: string, gradient: readonly [string, string], entranceDelay: number) => (
    <Entrance delay={entranceDelay} distance={16} scaleFrom={0.95} duration={400} style={styles.quickWrap} playKey={userId}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={hint}
        onPress={() => void capture(mode)}
        style={({ pressed }) => [styles.quickWrap, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
      >
        <Card style={styles.quick}>
          <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.quickIcon}>
            <Icon size={19} color="#FFFFFF" strokeWidth={2.2} />
          </LinearGradient>
          <View style={styles.quickText}>
            <Text style={[styles.quickTitle, { color: colors.textPrimary }]}>{title}</Text>
            <Text numberOfLines={1} style={[styles.quickHint, { color: colors.textSecondary }]}>{hint}</Text>
          </View>
        </Card>
      </Pressable>
    </Entrance>
  );

  const toolShortcuts = [
    { Icon: ArrowLeftRight, label: t('home_toolTransfer'), route: 'Transfer' },
    { Icon: Target, label: t('home_toolBudgets'), route: 'Budgets' },
    { Icon: PiggyBank, label: t('home_toolGoals'), route: 'Goals' },
    { Icon: HandCoins, label: t('home_toolDebts'), route: 'Debts' },
    { Icon: Repeat, label: t('home_toolRecurring'), route: 'Recurring' },
  ] as const;

  const sketchTints = ['#FFFFFF', colors.noteHighlight ?? '#FCE96A', '#DBEAFE', '#FBCFE8', '#DCFCE7'] as const;

  const tools = (
    <Entrance delay={260} distance={14} duration={380} playKey={userId}>
      <View style={styles.toolsRow}>
        {toolShortcuts.map(({ Icon, label, route }, idx) => {
          if (colors.sketchInk) {
            const circleBg = sketchTints[idx % sketchTints.length];
            return (
              <Pressable
                key={route}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => navigation.navigate(route)}
                style={({ pressed }) => [
                  styles.toolBubbleWrap,
                  { transform: [{ scale: pressed ? 0.94 : 1 }] },
                ]}
              >
                <View
                  style={[
                    styles.toolCircle,
                    {
                      backgroundColor: circleBg,
                      borderColor: colors.ink,
                      borderWidth: 1.65,
                    },
                    surfaceWebStyle(colors),
                  ]}
                >
                  <Icon size={18} color="#1F1D1A" strokeWidth={2.1} />
                </View>
                <Text numberOfLines={1} style={[styles.toolLabel, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>{label}</Text>
              </Pressable>
            );
          }

          return (
            <Pressable
              key={route}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => navigation.navigate(route)}
              style={({ pressed }) => [
                styles.tool,
                {
                  backgroundColor: pressed ? colors.bgInput : colors.bgCard,
                  borderRadius: colors.cardRadius - 2,
                  borderColor: colors.surfaceBorder,
                  borderWidth: colors.surfaceBorderWidth,
                  borderStyle: colors.surfaceBorderStyle,
                  shadowColor: colors.shadow,
                  shadowOpacity: colors.dark || colors.hardShadow ? 0 : 0.05,
                  elevation: colors.hardShadow ? 0 : 1,
                },
                surfaceWebStyle(colors),
              ]}
            >
              <View style={[styles.toolIcon, { backgroundColor: colors.accentSoft }]}><Icon size={17} color={colors.accent} strokeWidth={2.2} /></View>
              <Text numberOfLines={1} style={[styles.toolLabel, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Entrance>
  );

  const slices: Slice[] = useMemo(() => {
    if (!data) return [];
    const sorted = Object.entries(data.spending).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 4).map(([label, value]) => ({ label, value, color: categoryLook(label, 'expense').color }));
    const rest = sorted.slice(4).reduce((sum, [, value]) => sum + value, 0);
    return rest > 0 ? [...top, { label: 'Lainnya', value: rest, color: '#94A3B8' }] : top;
  }, [data]);

  const spending = data && data.month.expense > 0 && (
    <Entrance delay={400} distance={18} duration={440} playKey={userId}>
      <View style={styles.section}>
        <SectionTitle title={`${t('common_expense')} · ${localizedMonth.format(now)}`} action={t('tab_report')} onAction={() => navigation.getParent()?.navigate('Laporan')} />
        <Card style={styles.spendCard}>
          <ChartBloom delay={460} duration={540} playKey={userId}>
            <Donut slices={slices} center={showAmounts ? compact(data.month.expense) : '••••'} caption="Total keluar" />
          </ChartBloom>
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
    </Entrance>
  );

  const activeWalletIdx = selectedWalletIdx !== null && walletSummary && selectedWalletIdx < walletSummary.segments.length
    ? selectedWalletIdx
    : null;
  const selectedSegment = activeWalletIdx !== null && walletSummary
    ? walletSummary.segments[activeWalletIdx]
    : null;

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

  const selectedSegmentColor = selectedSegment ? walletColor(selectedSegment.colorIndex) : null;

  const walletBreakdown = data && walletSummary && (
    <View style={styles.section}>
      <SectionTitle title={t('home_walletSpread')} action={data.wallets.length ? t('home_manageWallets') : undefined} onAction={() => navigation.navigate('Accounts')} />
      {data.wallets.length ? (
        <View ref={(node) => registerTarget('wallets', node)} collapsable={false}>
          <Entrance delay={150} distance={20} duration={440} playKey={userId}>
            <Card padded={false} style={styles.listCard}>
              {walletPieSlices.length > 0 && (
                <View style={[styles.walletPieRow, { borderBottomColor: colors.border }]}>
                  <ChartBloom delay={220} duration={520} playKey={userId}>
                    <PieChart
                      slices={walletPieSlices}
                      size={94}
                      innerRadiusRatio={0.54}
                      interactionMode="tap-and-hold"
                      selectedIndex={activeWalletIdx}
                      onChangeSelection={setSelectedWalletIdx}
                      onScrubChange={setScrubbingPie}
                      centerTitle={String(data.wallets.length)}
                      centerSubtitle="dompet"
                    />
                  </ChartBloom>
                  <WalletPieLegend
                    segments={walletSummary.segments}
                    selectedSegment={selectedSegment}
                    selectedColor={selectedSegmentColor}
                    showAmounts={showAmounts}
                    positiveTotal={walletSummary.positiveTotal}
                    formatNumber={formatNumber}
                    hidden={hidden}
                    colors={colors}
                  />
                </View>
              )}

            {visibleWallets.map((item, index) => {
              const { wallet, colorIndex, balance: bal, share } = item;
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
              const isHighlighted = selectedSegment?.wallet.id === wallet.id;
              const segColor = walletColor(colorIndex);
              return (
                <Entrance key={wallet.id} delay={210 + Math.min(index, 5) * 45} distance={10} duration={340} playKey={userId}>
                  <CompactWalletRow
                    wallet={wallet}
                    kindText={kindText}
                    amountText={amountText}
                    shareText={shareText}
                    bal={bal}
                    segColor={segColor}
                    hasTopBorder={index > 0 || walletPieSlices.length > 0}
                    highlighted={isHighlighted}
                    colors={colors}
                    onPress={() => { tapLight(); setDetailWallet(item); }}
                  />
                </Entrance>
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
          </Entrance>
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
    <Entrance delay={320} distance={18} duration={440} playKey={userId}>
      <View style={styles.section}>
        <SectionTitle title={t('home_recentTransactions')} action={data.recent.length ? t('common_seeAll') : undefined} onAction={() => navigation.navigate('TransactionsList')} />
        {recentItems.length ? (
          <Card padded={false} style={styles.listCard}>
            {recentItems.map((item, index) => {
              const date = item.transaction_date ? new Date(item.transaction_date) : null;
              const type = item.categories?.type;
              const amount = Number(item.amount);
              const title = (showAmounts && item.notes) || item.categories?.name || 'Transaksi';
              const meta = [item.categories?.name !== title ? item.categories?.name : null, item.accounts?.name, date && !Number.isNaN(date.getTime()) ? localizedShortDate.format(date) : null].filter(Boolean).join(' · ');
              return (
                <Entrance key={item.id} delay={350 + index * 40} distance={8} duration={300} playKey={userId}>
                  <Pressable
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
                </Entrance>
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
    </Entrance>
  );

  const smartAlerts = data && data.alerts.length > 0 && (
    <Entrance delay={110} distance={14} duration={380} playKey={userId}>
      <Card padded={false} style={styles.listCard}>
        {data.alerts.map((alert, idx) => {
          const isDanger = alert.severity === 'danger';
          const Icon = isDanger ? TriangleAlert : Clock;
          const tint = isDanger ? colors.red : colors.warning;
          const bg = isDanger ? colors.redBg : colors.warningBg;
          return (
            <Pressable
              key={alert.id}
              accessibilityRole="button"
              onPress={() => navigation.navigate(alert.route)}
              style={({ pressed }) => [
                styles.alertRow,
                idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.bgInput },
              ]}
            >
              <View style={[styles.alertIcon, { backgroundColor: bg }]}>
                <Icon size={17} color={tint} />
              </View>
              <View style={styles.rowText}>
                <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{alert.title}</Text>
                <Text numberOfLines={1} style={[styles.rowMeta, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>{alert.subtitle}</Text>
              </View>
              <ChevronRight size={17} color={colors.textMuted} />
            </Pressable>
          );
        })}
      </Card>
    </Entrance>
  );

  const lastTxDateKey = useMemo(() => {
    const first = data?.recent[0]?.transaction_date;
    if (!first) return null;
    const d = new Date(first);
    return Number.isNaN(d.getTime()) ? null : localDateKey(d);
  }, [data?.recent]);

  const showReminderBanner = useMemo(
    () => Boolean(data && shouldShowDailyReminder(reminderConfig, lastTxDateKey, now)),
    [data, reminderConfig, lastTxDateKey],
  );

  const insightCard = data && (data.safeToSpend || showReminderBanner) && (
    <Entrance delay={125} distance={12} duration={360} playKey={userId}>
      <Card padded={false} style={styles.listCard}>
        {showReminderBanner && (
          <Pressable
            accessibilityRole="button"
            onPress={() => { tapLight(); navigation.push('TransactionForm', { capture: 'manual', at: Date.now() }); }}
            style={({ pressed }) => [styles.alertRow, pressed && { backgroundColor: colors.bgInput }]}
          >
            <View style={[styles.alertIcon, { backgroundColor: colors.accentSoft }]}>
              <BellRing size={17} color={colors.accent} />
            </View>
            <View style={styles.rowText}>
              <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                {t('home_reminderBanner')}
              </Text>
              <Text numberOfLines={1} style={[styles.rowMeta, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>
                {t('home_reminderAction')}
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </Pressable>
        )}
        {data.safeToSpend && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (data.safeToSpend?.source === 'budgets') navigation.navigate('Budgets');
              else navigation.getParent()?.navigate('Laporan');
            }}
            style={({ pressed }) => [
              styles.alertRow,
              showReminderBanner && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              pressed && { backgroundColor: colors.bgInput },
            ]}
          >
            <View style={[styles.alertIcon, { backgroundColor: colors.greenBg }]}>
              <Sparkles size={17} color={colors.green} />
            </View>
            <View style={styles.rowText}>
              <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                {showAmounts
                  ? t('home_safeDaily', { amount: formatNumber(data.safeToSpend.dailyLimit) })
                  : `${t('home_safeDaily', { amount: hiddenMask })}`}
              </Text>
              <Text numberOfLines={1} style={[styles.rowMeta, { color: data.safeToSpend.burnDay ? colors.warning : colors.textSecondary, fontFamily: colors.fontBody }]}>
                {data.safeToSpend.burnDay
                  ? t('home_safeBurn', { day: data.safeToSpend.burnDay })
                  : t('home_safeDailyDays', { days: data.safeToSpend.daysLeft })}
              </Text>
            </View>
            <ChevronRight size={17} color={colors.textMuted} />
          </Pressable>
        )}
      </Card>
    </Entrance>
  );

  const detailWalletRecent = useMemo(() => {
    if (!detailWallet || !data) return [];
    return data.recent.filter((tx) => tx.account_id === detailWallet.wallet.id).slice(0, 5);
  }, [detailWallet, data]);

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScrollView
        ref={scrollRef}
        scrollEnabled={!scrubbingPie}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.content, stepIndex !== null && styles.tourPadding]}
        refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {header}
        {!!error && <InlineNotice message={error} onRetry={refresh} />}
        {loading && !data && <HomeSkeleton />}
        {data && (
          <>
            <View ref={(node) => registerTarget('balance', node)} collapsable={false}>
              {balance}
            </View>
            <View
              ref={(node) => registerTarget('quick', node)}
              collapsable={false}
              style={styles.quickRow}
              onLayout={(event) => { sectionY.current.quick = event.nativeEvent.layout.y; }}
            >
              {quick('voice', Mic, t('capture_voice'), t('tab_record'), [colors.gradient[0], colors.gradient[2]], 110)}
              {quick('receipt', Camera, t('capture_receipt'), t('tab_record'), ['#047857', '#0F766E'], 160)}
            </View>
            {smartAlerts}
            {insightCard}
            {tools}
            <View
              onLayout={(event) => { sectionY.current.wallets = event.nativeEvent.layout.y; }}
            >
              {walletBreakdown}
            </View>
            {activity}
            {spending}
          </>
        )}
      </ScrollView>
      {detailWallet && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setDetailWallet(null)}>
          <Pressable accessibilityLabel={t('common_close')} style={styles.modalScrim} onPress={() => setDetailWallet(null)} />
          <View style={styles.modalCenter} pointerEvents="box-none">
            <View
              accessibilityViewIsModal
              style={[
                styles.walletSheet,
                {
                  backgroundColor: colors.bgModal,
                  borderRadius: colors.cardRadius + 4,
                  borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border,
                  borderWidth: Math.max(1, colors.surfaceBorderWidth),
                },
                surfaceWebStyle(colors),
              ]}
            >
              <View style={styles.walletSheetHead}>
                <WalletBadge
                  type={detailWallet.wallet.type}
                  color={walletColor(detailWallet.colorIndex)}
                  providerCode={detailWallet.wallet.provider_code}
                  walletName={detailWallet.wallet.name}
                  size={38}
                />
                <View style={styles.rowText}>
                  <Text numberOfLines={1} style={[styles.walletSheetTitle, { color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>
                    {detailWallet.wallet.name}
                  </Text>
                  <Text style={[styles.rowMeta, { color: colors.textSecondary }]}>
                    {WALLET_KIND_LABELS[detailWallet.wallet.type] ?? 'Dompet'} · {detailWallet.share}%
                  </Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel={t('common_close')} onPress={() => setDetailWallet(null)} hitSlop={8} style={styles.iconButton}>
                  <X size={18} color={colors.textPrimary} />
                </Pressable>
              </View>
              <Text style={[styles.walletSheetBalance, { color: detailWallet.balance < 0 ? colors.red : colors.textPrimary, fontFamily: colors.fontDisplay }]}>
                {showAmounts ? `${detailWallet.balance < 0 ? '−' : ''}Rp${formatNumber(Math.abs(detailWallet.balance))}` : `Rp${hidden}`}
              </Text>
              {detailWalletRecent.length > 0 && (
                <View style={styles.walletSheetRecent}>
                  <Text style={[styles.rowMeta, { color: colors.textSecondary, fontFamily: colors.fontSemibold }]}>
                    {t('home_walletRecent')}
                  </Text>
                  {detailWalletRecent.map((tx) => {
                    const kind = tx.categories?.type;
                    return (
                      <View key={tx.id} style={styles.walletSheetTx}>
                        <CategoryIcon name={tx.categories?.name} type={kind} size={28} />
                        <Text numberOfLines={1} style={[styles.rowTitle, { flex: 1, color: colors.textPrimary }]}>
                          {(showAmounts && tx.notes) || tx.categories?.name || 'Transaksi'}
                        </Text>
                        <Text style={[styles.rowAmount, { color: kind === 'income' ? colors.green : colors.red }]}>
                          {kind === 'income' ? '+' : '−'}{show(Number(tx.amount))}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
              <View style={styles.walletSheetActions}>
                <ActionButton
                  size="sm"
                  label={t('home_recordHere')}
                  onPress={() => {
                    const id = detailWallet.wallet.id;
                    setDetailWallet(null);
                    navigation.push('TransactionForm', { capture: 'manual', accountId: id, at: Date.now() });
                  }}
                />
                <ActionButton
                  size="sm"
                  variant="secondary"
                  label={t('home_seeHistory')}
                  onPress={() => {
                    const id = detailWallet.wallet.id;
                    setDetailWallet(null);
                    navigation.navigate('TransactionsList', { accountId: id, at: Date.now() });
                  }}
                />
                <ActionButton
                  size="sm"
                  variant="quiet"
                  label={t('home_manageWallets')}
                  onPress={() => {
                    setDetailWallet(null);
                    navigation.navigate('Accounts');
                  }}
                />
              </View>
            </View>
          </View>
        </Modal>
      )}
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
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: 14, paddingTop: 8, paddingBottom: 24, gap: 14 },
  tourPadding: { paddingBottom: 320 },
  top: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.display, fontSize: 16 },
  hello: { flex: 1, minWidth: 0 },
  greet: { fontFamily: fonts.medium, fontSize: 12 },
  name: { fontFamily: fonts.display, fontSize: 18.5, letterSpacing: -0.4 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  loading: { minHeight: 200, alignItems: 'center', justifyContent: 'center' },
  balanceHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { fontFamily: fonts.semibold, fontSize: 12.5 },
  eye: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  flow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  flowCell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 7, padding: 8, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.14)', minWidth: 0 },
  flowIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  flowText: { flex: 1, minWidth: 0 },
  flowLabel: { fontFamily: fonts.medium, fontSize: 10.5 },
  flowValue: { fontFamily: fonts.bold, fontSize: 13.5, fontVariant: ['tabular-nums'] },
  quickRow: { flexDirection: 'row', gap: 10 },
  toolsRow: { flexDirection: 'row', gap: 8 },
  tool: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 9, borderRadius: 16, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  toolBubbleWrap: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 2 },
  toolCircle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  toolIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { fontFamily: fonts.semibold, fontSize: 11 },
  quickWrap: { flex: 1 },
  quick: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  quickIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickText: { flex: 1, minWidth: 0 },
  quickTitle: { fontFamily: fonts.bold, fontSize: 13.5 },
  quickHint: { fontFamily: fonts.regular, fontSize: 11 },
  section: { gap: 8 },
  listCard: { overflow: 'hidden' },
  spendCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  legend: { flex: 1, gap: 7, minWidth: 0 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendDot: { width: 9, height: 9, borderRadius: 4.5 },
  legendLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 12.5 },
  legendValue: { fontFamily: fonts.bold, fontSize: 12.5, fontVariant: ['tabular-nums'] },
  walletPieRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  walletLegendStage: { flex: 1, minWidth: 0, minHeight: 76, justifyContent: 'center', position: 'relative' },
  walletLegend: { flex: 1, gap: 4, minWidth: 0, justifyContent: 'center' },
  walletLegendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  walletLegendDot: { width: 8, height: 8, borderRadius: 4 },
  walletLegendLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 12 },
  walletLegendVal: { fontFamily: fonts.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  walletLegendPct: { fontFamily: fonts.semibold, fontSize: 11, fontVariant: ['tabular-nums'], minWidth: 26, textAlign: 'right' },
  spotlightOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center' },
  spotlightBox: { borderRadius: 10, borderWidth: 1.5, paddingHorizontal: 9, paddingVertical: 6 },
  spotlightInner: { gap: 3 },
  spotlightHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  spotlightName: { flex: 1, fontFamily: fonts.bold, fontSize: 12.5 },
  spotlightMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  spotlightVal: { fontFamily: fonts.display, fontSize: 14, fontVariant: ['tabular-nums'] },
  pieHint: { fontFamily: fonts.medium, fontSize: 10, marginTop: 1 },
  compactWalletRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingVertical: 8, minHeight: 46, position: 'relative', overflow: 'hidden' },
  rowHighlightBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  rowAccentPill: { position: 'absolute', left: 0, top: 6, bottom: 6, width: 3.5, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  compactWalletText: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  compactWalletName: { fontFamily: fonts.semibold, fontSize: 12.5, flexShrink: 1 },
  compactWalletKind: { fontFamily: fonts.regular, fontSize: 11 },
  compactWalletRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  compactWalletAmount: { fontFamily: fonts.bold, fontSize: 12.5, fontVariant: ['tabular-nums'] },
  sharePill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.chip },
  sharePillText: { fontFamily: fonts.bold, fontSize: 10.5, fontVariant: ['tabular-nums'] },
  walletFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', borderTopWidth: StyleSheet.hairlineWidth, minHeight: 44 },
  footerAction: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: 44 },
  footerActionText: { fontFamily: fonts.semibold, fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, minHeight: 46, paddingVertical: 7 },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 13 },
  rowMeta: { fontFamily: fonts.regular, fontSize: 11 },
  rowAmount: { fontFamily: fonts.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
  empty: { gap: 8 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 16, letterSpacing: -0.2 },
  alertRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, paddingVertical: 9 },
  alertIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  modalScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(14,12,40,0.48)' },
  modalCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 18 },
  walletSheet: { width: '100%', maxWidth: 380, padding: 18, gap: 12, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  walletSheetHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  walletSheetTitle: { fontSize: 17 },
  walletSheetBalance: { fontSize: 26, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  walletSheetRecent: { gap: 8, paddingTop: 4 },
  walletSheetTx: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  walletSheetActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 4 },
});
