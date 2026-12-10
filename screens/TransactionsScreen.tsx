import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { Copy, Plus, Search, Trash2, X } from 'lucide-react-native';
import { CategoryIcon } from '../components/CategoryIcon';
import { ActionButton, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles, surfaceWebStyle } from '../components/FinanceUI';
import { ProviderLogo } from '../components/ProviderLogo';
import { ListSkeleton } from '../components/Skeleton';
import { resolveProvider } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../context/CategoriesContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrivacy } from '../context/PrivacyContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { deleteTransaction, fetchAllTransactions, fetchTransactions, fetchWallets, getCachedTransactions, getCachedWallets, saveTransaction } from '../lib/financeData';
import type { PageCursor, SaveRequest, Transaction, TransactionKind, Wallet } from '../lib/financeData';
import { tapLight } from '../lib/haptics';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';
import { fonts, radius } from '../constants/type';
import { localDateKey } from '../lib/transactionInput';
import { summarizeDayNet, summarizeFilteredTransactions } from '../lib/uxHelpers';

const pageSize = 30;

function dayKey(item: Transaction) {
  const date = item.transaction_date ? new Date(item.transaction_date) : null;
  return date && !Number.isNaN(date.getTime()) ? localDateKey(date) : '';
}

function dayLabelWithKeys(
  key: string,
  todayKey: string,
  yesterdayKey: string,
  todayText: string,
  yesterdayText: string,
  formatter: Intl.DateTimeFormat,
) {
  if (!key) return '—';
  if (key === todayKey) return todayText;
  if (key === yesterdayKey) return yesterdayText;
  const [year, month, day] = key.split('-').map(Number);
  return formatter.format(new Date(year, month - 1, day));
}

interface DisplayRow {
  item: Transaction;
  title: string;
  meta: string;
  type: TransactionKind | undefined;
  amount: number;
  headerLabel: string | null;
  dayNet: number | null;
  first: boolean;
  last: boolean;
}

const TransactionRow = memo(function TransactionRow({
  entry,
  index,
  showAmounts,
  hiddenMask,
  onPress,
  onDuplicate,
  onDelete,
}: {
  entry: DisplayRow;
  index: number;
  showAmounts: boolean;
  hiddenMask: string;
  onPress: (id: string) => void;
  onDuplicate: (item: Transaction) => void;
  onDelete: (item: Transaction) => void;
}) {
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const { item, title, meta, type, amount, headerLabel, dayNet, first, last } = entry;
  const canDuplicate = Boolean(item.account_id && item.categories?.name && item.categories?.type);
  const canDelete = !item.id.startsWith('fee-');
  const shownTitle = showAmounts ? title : (item.categories?.name ?? 'Transaksi');
  const shownAmount = showAmounts ? formatNumber(amount) : hiddenMask;
  return (
    <View>
      {headerLabel !== null && (
        <View style={[styles.dayRow, index > 0 && styles.dayGap]}>
          <Text accessibilityRole="header" style={[styles.day, { color: colors.textSecondary, fontFamily: colors.fontBold }]}>
            {headerLabel}
          </Text>
          {dayNet !== null && dayNet !== 0 && (
            <Text style={[styles.dayNet, { color: dayNet > 0 ? colors.green : colors.red, fontFamily: colors.fontBold }]}>
              {dayNet > 0 ? '+' : '−'}Rp{showAmounts ? formatNumber(Math.abs(dayNet)) : hiddenMask}
            </Text>
          )}
        </View>
      )}
      <View
        style={[styles.itemWrap, {
          backgroundColor: colors.bgCard,
          borderTopLeftRadius: first ? radius.card : 0, borderTopRightRadius: first ? radius.card : 0,
          borderBottomLeftRadius: last ? radius.card : 0, borderBottomRightRadius: last ? radius.card : 0,
        }, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
      >
        <Pressable
          style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.bgInput }]}
          accessibilityRole="button"
          accessibilityLabel={`${shownTitle}, ${type === 'income' ? t('common_income') : t('common_expense')} ${showAmounts ? formatNumber(amount) : ''}, ${item.accounts?.name ?? ''}.`}
          onPress={() => onPress(item.id)}
        >
          <CategoryIcon name={item.categories?.name} type={type} />
          <View style={styles.itemDetails}>
            <Text style={[styles.entryTitle, { color: colors.textPrimary }]} numberOfLines={1}>{shownTitle}</Text>
            <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>{meta}</Text>
          </View>
          <Text style={[styles.amount, { color: type === 'income' ? colors.green : colors.red }]}>{type === 'income' ? '+' : type === 'expense' ? '−' : ''}{shownAmount}</Text>
        </Pressable>
        {canDuplicate && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('tx_duplicate')}: ${shownTitle}`}
            onPress={() => { tapLight(); onDuplicate(item); }}
            hitSlop={6}
            style={({ pressed }) => [styles.rowIconBtn, { backgroundColor: pressed ? colors.accentSoft : 'transparent' }]}
          >
            <Copy size={15} color={colors.textMuted} />
          </Pressable>
        )}
        {canDelete && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('common_delete')}: ${shownTitle}`}
            onPress={() => { tapLight(); onDelete(item); }}
            hitSlop={6}
            style={({ pressed }) => [styles.rowIconBtn, { backgroundColor: pressed ? colors.redBg : 'transparent', marginRight: 6 }]}
          >
            <Trash2 size={15} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
    </View>
  );
});

type Props = NativeStackScreenProps<HomeStackParamList, 'TransactionsList'>;

export default function TransactionsScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { locale, t } = useLanguage();
  const { showAmounts, hiddenMask } = usePrivacy();
  const { showToast } = useToast();
  const { expense: expenseCategories, income: incomeCategories } = useCategories();
  const userId = user?.id;
  const routeParams = route.params;
  const initialFilter = JSON.stringify([userId, null, '', null, null]);
  const initialPage = getCachedTransactions(userId, { accountId: null, kind: null }, pageSize);
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [account, setAccount] = useState<string | null>(() => routeParams?.accountId ?? null);
  const [kind, setKind] = useState<TransactionKind | null>(() => routeParams?.kind ?? null);
  const [category, setCategory] = useState<string | null>(() => routeParams?.category ?? null);
  const [searchInput, setSearchInput] = useState(() => routeParams?.search ?? '');
  const [search, setSearch] = useState(() => routeParams?.search ?? '');
  const [rows, setRows] = useState<Transaction[]>(() => initialPage?.rows ?? []);
  const [loading, setLoading] = useState(() => !initialPage);
  const [finishedFilter, setFinishedFilter] = useState<string | null>(() => (initialPage ? initialFilter : null));
  const [next, setNext] = useState<PageCursor | null>(() => initialPage?.next ?? null);
  const [error, setError] = useState('');
  const [walletError, setWalletError] = useState('');
  const [retry, setRetry] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState(false);
  const pagePending = useRef(false);
  const forceRetryRef = useRef(false);
  const scope = useRef<AbortController | null>(null);
  const filter = JSON.stringify([userId, account, search, kind, category]);
  const finishedFilterRef = useRef(finishedFilter);
  finishedFilterRef.current = finishedFilter;

  useEffect(() => {
    if (!routeParams) return;
    if (routeParams.accountId !== undefined) setAccount(routeParams.accountId ?? null);
    if (routeParams.kind !== undefined) setKind(routeParams.kind ?? null);
    if (routeParams.category !== undefined) setCategory(routeParams.category ?? null);
    if (routeParams.search !== undefined) {
      setSearchInput(routeParams.search);
      setSearch(routeParams.search);
    }
  }, [routeParams?.at, routeParams?.accountId, routeParams?.kind, routeParams?.category, routeParams?.search]);

  const dayFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    [locale],
  );

  const loadPage = useCallback(async (signal: AbortSignal, cursor?: PageCursor | null, force?: boolean) => {
    if (!userId || pagePending.current) return;
    pagePending.current = true;
    const scopeFilter = { accountId: account, kind };
    const cachedFirstPage = !cursor && !search && !category && !force ? getCachedTransactions(userId, scopeFilter, pageSize) : null;
    if (cachedFirstPage && finishedFilterRef.current !== filter) {
      setRows(cachedFirstPage.rows);
      setFinishedFilter(filter);
      setNext(cachedFirstPage.next);
    }
    const alreadyShowingFilter = finishedFilterRef.current === filter || Boolean(cachedFirstPage);
    if (!alreadyShowingFilter || cursor || force) {
      setLoading(true);
    }
    setError('');
    try {
      let page: Transaction[];
      let after: PageCursor | null = null;
      if (search || category) {
        // Firestore has no substring/multi-field combination for arbitrary notes; match client-side across user's ledger.
        const needle = search.toLocaleLowerCase('id-ID');
        page = (await fetchAllTransactions(userId, scopeFilter, { force })).filter((item) => {
          if (category && item.categories?.name !== category) return false;
          if (!needle) return true;
          return [item.notes, item.categories?.name, item.accounts?.name].some((text) => text?.toLocaleLowerCase('id-ID').includes(needle));
        });
      } else {
        const result = await fetchTransactions(userId, scopeFilter, pageSize, cursor, { force });
        page = result.rows;
        after = result.next;
      }
      if (signal.aborted) return;
      setRows((previous) => cursor ? [...previous, ...page] : page);
      setFinishedFilter(filter);
      setNext(after);
    } catch {
      if (!signal.aborted) setError('Riwayat transaksi gagal dimuat. Periksa koneksi dan coba lagi.');
    } finally {
      if (!signal.aborted) {
        pagePending.current = false;
        setLoading(false);
      }
    }
  }, [userId, account, search, kind, category, filter]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    scope.current = controller;
    pagePending.current = false;
    const force = forceRetryRef.current;
    forceRetryRef.current = false;
    void loadPage(controller.signal, null, force);
    return () => { controller.abort(); scope.current = null; };
  }, [loadPage, retry]));

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    const controller = new AbortController();
    setWalletError('');
    fetchWallets(userId, controller.signal, { force: retry > 0 }).then((data) => {
      if (!controller.signal.aborted) setWallets(data);
    }).catch(() => {
      if (!controller.signal.aborted) setWalletError('Filter dompet belum bisa dimuat.');
    });
    return () => controller.abort();
  }, [userId, retry]));

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === search) return;
    const timer = setTimeout(() => setSearch(trimmed), 250);
    return () => clearTimeout(timer);
  }, [searchInput, search]);

  function applySearch() {
    setSearch(searchInput.trim());
  }

  const currentRows = finishedFilter === filter ? rows : [];
  const displayRows = useMemo<DisplayRow[]>(() => {
    if (!currentRows.length) return [];
    const today = new Date();
    const todayKey = localDateKey(today);
    const yesterdayKey = localDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));
    const keys = currentRows.map(dayKey);
    const dayTotals = summarizeDayNet(
      currentRows.map((item, idx) => ({
        dayKey: keys[idx],
        type: item.categories?.type,
        amount: Math.abs(Number(item.amount)),
      })),
    );
    return currentRows.map((item, index) => {
      const key = keys[index];
      const first = index === 0 || keys[index - 1] !== key;
      const last = index === currentRows.length - 1 || keys[index + 1] !== key;
      const summary = key ? dayTotals[key] : undefined;
      return {
        item,
        title: item.notes || item.categories?.name || 'Transaksi lama',
        meta: [item.notes ? item.categories?.name : null, item.accounts?.name ?? 'Dompet belum diketahui'].filter(Boolean).join(' · '),
        type: item.categories?.type,
        amount: Math.abs(Number(item.amount)),
        headerLabel: first ? dayLabelWithKeys(key, todayKey, yesterdayKey, t('history_today'), t('history_yesterday'), dayFormat) : null,
        dayNet: first && summary ? summary.net : null,
        first,
        last,
      };
    });
  }, [currentRows, dayFormat, t]);

  const categoryChoices = useMemo(() => {
    if (kind === 'income') return incomeCategories;
    if (kind === 'expense') return expenseCategories;
    return [...new Set([...expenseCategories, ...incomeCategories])];
  }, [kind, expenseCategories, incomeCategories]);

  const filtered = !!(account || search || kind || category);
  const filteredSummary = useMemo(
    () => (filtered && currentRows.length > 0 ? summarizeFilteredTransactions(currentRows) : null),
    [filtered, currentRows],
  );

  const openTransaction = useCallback((id: string) => {
    navigation.push('TransactionForm', { transactionId: id });
  }, [navigation]);

  const duplicateTransaction = useCallback((item: Transaction) => {
    if (!item.account_id || !item.categories?.name || !item.categories?.type) return;
    navigation.push('TransactionForm', {
      duplicateFrom: {
        type: item.categories.type,
        accountId: item.account_id,
        category: item.categories.name,
        amount: Math.abs(Number(item.amount)),
        notes: item.notes ?? '',
      },
      at: Date.now(),
    });
  }, [navigation]);

  const confirmDeleteRow = useCallback(async () => {
    if (!userId || !deleteTarget || deleting) return;
    const removed = deleteTarget;
    let restoreReq: SaveRequest | null = null;
    if (removed.account_id && removed.categories?.name && removed.categories?.type) {
      try {
        restoreReq = {
          id: randomUUID(),
          isNew: true,
          accountId: removed.account_id,
          category: removed.categories.name,
          type: removed.categories.type,
          amount: Math.abs(Number(removed.amount)),
          notes: removed.notes ?? null,
          date: removed.transaction_date ? new Date(removed.transaction_date) : new Date(),
        };
      } catch {
        restoreReq = null;
      }
    }
    setDeleting(true);
    try {
      await deleteTransaction(userId, removed.id);
      setDeleteTarget(null);
      setRows((prev) => prev.filter((r) => r.id !== removed.id));
      showToast(
        t('toast_txDeleted'),
        'info',
        restoreReq
          ? {
            label: t('toast_undo'),
            onPress: async () => {
              try {
                await saveTransaction(userId, restoreReq);
                forceRetryRef.current = true;
                setRetry((v) => v + 1);
                showToast(t('toast_txRestored'));
              } catch {
                showToast(t('toast_undoFailed'), 'error');
              }
            },
          }
          : undefined,
      );
    } catch {
      setDeleteTarget(null);
      setError('Penghapusan gagal. Periksa koneksi lalu coba lagi.');
    } finally {
      setDeleting(false);
    }
  }, [userId, deleteTarget, deleting, showToast, t]);

  const keyExtractor = useCallback((entry: DisplayRow) => entry.item.id, []);
  const renderRow = useCallback(({ item: entry, index }: { item: DisplayRow; index: number }) => (
    <TransactionRow
      entry={entry}
      index={index}
      showAmounts={showAmounts}
      hiddenMask={hiddenMask}
      onPress={openTransaction}
      onDuplicate={duplicateTransaction}
      onDelete={setDeleteTarget}
    />
  ), [showAmounts, hiddenMask, openTransaction, duplicateTransaction]);

  const clear = () => { setAccount(null); setKind(null); setCategory(null); setSearchInput(''); setSearch(''); };
  const handleRetry = () => { forceRetryRef.current = true; setRetry((id) => id + 1); };
  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader
        title={t('history_title')}
        onBack={navigation.getState().index > 0 ? () => navigation.goBack() : undefined}
        action={(
          <Pressable accessibilityRole="button" accessibilityLabel={t('capture_manual')} onPress={() => navigation.push('TransactionForm', { capture: 'manual', at: Date.now() })} style={({ pressed }) => [styles.addButton, { backgroundColor: pressed ? colors.accentSoft : colors.bgCard, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]}>
            <Plus size={20} color={colors.accent} />
          </Pressable>
        )}
      />
      <FlatList
        contentContainerStyle={[financeStyles.content, styles.list]}
        data={displayRows}
        keyExtractor={keyExtractor}
        renderItem={renderRow}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        initialNumToRender={15}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS !== 'web'}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (next && !loading && !error && scope.current) {
            void loadPage(scope.current.signal, next);
          }
        }}
        refreshControl={<RefreshControl refreshing={loading && displayRows.length > 0} onRefresh={handleRetry} tintColor={colors.accent} colors={[colors.accent]} />}
        ListHeaderComponent={(
          <View style={styles.filters}>
            <View style={[styles.search, { backgroundColor: colors.bgCard, borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border, borderWidth: Math.max(1, colors.surfaceBorderWidth), borderStyle: colors.surfaceBorderStyle, borderRadius: colors.controlRadius }, surfaceWebStyle(colors)]}>
              <Search size={18} color={colors.textMuted} />
              <TextInput
                accessibilityLabel={t('history_searchPlaceholder')}
                placeholder={t('history_searchPlaceholder')}
                placeholderTextColor={colors.textMuted}
                value={searchInput}
                onChangeText={setSearchInput}
                onSubmitEditing={applySearch}
                onBlur={applySearch}
                returnKeyType="search"
                maxLength={100}
                style={[styles.searchInput, { color: colors.textPrimary, fontFamily: colors.fontMedium }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
              />
              {!!searchInput && (
                <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => { setSearchInput(''); setSearch(''); }} hitSlop={10}>
                  <X size={18} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
            <View style={[styles.segment, { backgroundColor: colors.bgCard, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]} accessibilityRole="radiogroup">
              {([[null, t('common_all')], ['income', t('common_income')], ['expense', t('common_expense')]] as const).map(([value, label]) => {
                const selected = kind === value;
                return (
                  <Pressable key={label} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => { tapLight(); setKind(value); setCategory(null); }} style={[styles.segmentItem, selected && { backgroundColor: colors.accent }]}>
                    <Text style={[styles.segmentText, { color: selected ? colors.onAccent : colors.textSecondary, fontFamily: colors.fontBold }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {wallets.length > 1 && (
              <View style={financeStyles.choices}>
                <Choice label={t('common_all')} selected={!account} onPress={() => setAccount(null)} />
                {wallets.map((wallet, index) => {
                  const provider = resolveProvider(wallet.provider_code, wallet.name);
                  return (
                    <Choice
                      key={wallet.id}
                      swatch={walletColor(index)}
                      leading={provider ? <ProviderLogo code={provider.code} size={22} /> : undefined}
                      label={wallet.archived_at ? `${wallet.name} · Arsip` : wallet.name}
                      selected={account === wallet.id}
                      onPress={() => setAccount(wallet.id)}
                    />
                  );
                })}
              </View>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catFilterRow}>
              <Choice label={t('history_allCategories')} selected={!category} onPress={() => setCategory(null)} />
              {categoryChoices.map((catName) => (
                <Choice key={catName} label={catName} selected={category === catName} onPress={() => setCategory(category === catName ? null : catName)} />
              ))}
            </ScrollView>
            {filteredSummary && (
              <View style={[styles.summaryStrip, { backgroundColor: colors.bgCard, borderColor: colors.surfaceBorder, borderWidth: Math.max(1, colors.surfaceBorderWidth) }, surfaceWebStyle(colors)]}>
                <Text style={[styles.summaryStripCount, { color: colors.textSecondary, fontFamily: colors.fontSemibold }]}>
                  {t('history_summaryStrip', { count: filteredSummary.count })}
                </Text>
                <View style={styles.summaryStripValues}>
                  {filteredSummary.income > 0 && (
                    <Text style={[styles.summaryStripVal, { color: colors.green, fontFamily: colors.fontBold }]}>
                      +Rp{showAmounts ? formatNumber(filteredSummary.income) : hiddenMask}
                    </Text>
                  )}
                  {filteredSummary.expense > 0 && (
                    <Text style={[styles.summaryStripVal, { color: colors.red, fontFamily: colors.fontBold }]}>
                      −Rp{showAmounts ? formatNumber(filteredSummary.expense) : hiddenMask}
                    </Text>
                  )}
                </View>
              </View>
            )}
            {!!walletError && <InlineNotice message={walletError} onRetry={handleRetry} />}
            {!!error && <InlineNotice message={error} onRetry={handleRetry} />}
          </View>
        )}
        ListEmptyComponent={loading ? <ListSkeleton rows={6} /> : error ? null : (
          <View style={[styles.empty, { backgroundColor: colors.bgCard, borderRadius: colors.cardRadius, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{t('history_empty')}</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>{filtered ? 'Ubah atau bersihkan filter untuk melihat transaksi lain.' : 'Ketuk tombol + di bawah untuk merekam suara atau memotret struk.'}</Text>
            {filtered ? <ActionButton label={t('history_clearFilter')} onPress={clear} variant="secondary" /> : <ActionButton label={t('capture_manual')} onPress={() => navigation.push('TransactionForm', { capture: 'manual', at: Date.now() })} />}
          </View>
        )}
        ListFooterComponent={displayRows.length ? (
          loading ? <ActivityIndicator style={styles.footer} accessibilityLabel="Memuat transaksi" color={colors.accent} /> : next && !error ? (
            <View style={styles.footer}>
              <ActionButton label={t('history_loadMore')} variant="secondary" onPress={() => {
                if (scope.current) void loadPage(scope.current.signal, next);
              }} />
            </View>
          ) : null
        ) : null}
      />
      {deleteTarget && (
        <ConfirmDialog
          title={t('history_deleteConfirm')}
          message={t('history_deleteMsg')}
          action={t('common_delete')}
          busy={deleting}
          onConfirm={confirmDeleteRow}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { gap: 0 },
  addButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  filters: { gap: 12, marginBottom: 16 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 14, minHeight: 50 },
  searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 15, paddingVertical: 12 },
  segment: { flexDirection: 'row', borderRadius: radius.chip, padding: 4 },
  segmentItem: { flex: 1, minHeight: 44, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: fonts.bold, fontSize: 13.5 },
  catFilterRow: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  summaryStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 13, paddingVertical: 10, borderRadius: radius.control, gap: 10 },
  summaryStripCount: { fontSize: 12.5 },
  summaryStripValues: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryStripVal: { fontSize: 12.5, fontVariant: ['tabular-nums'] },
  dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, paddingHorizontal: 4, gap: 10 },
  day: { fontFamily: fonts.bold, fontSize: 14, flex: 1 },
  dayNet: { fontSize: 13, fontVariant: ['tabular-nums'] },
  dayGap: { marginTop: 18 },
  itemWrap: { flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  item: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 8, paddingVertical: 12, minHeight: 68 },
  rowIconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  itemDetails: { gap: 2, minWidth: 0, flex: 1 },
  entryTitle: { fontSize: 15, fontFamily: fonts.semibold },
  meta: { fontSize: 12.5, fontFamily: fonts.regular },
  amount: { fontFamily: fonts.bold, fontSize: 14.5, fontVariant: ['tabular-nums'] },
  empty: { gap: 10, padding: 18, borderRadius: radius.card },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 17 },
  footer: { marginTop: 16 },
});
