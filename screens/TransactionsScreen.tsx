import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Plus, Search, X } from 'lucide-react-native';
import { CategoryIcon } from '../components/CategoryIcon';
import { ActionButton, Choice, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import { ProviderLogo } from '../components/ProviderLogo';
import { resolveProvider } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { fetchAllTransactions, fetchTransactions, fetchWallets, getCachedTransactions, getCachedWallets } from '../lib/financeData';
import type { PageCursor, Transaction, TransactionKind, Wallet } from '../lib/financeData';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';
import { fonts, radius } from '../constants/type';
import { localDateKey } from '../lib/transactionInput';

const pageSize = 30;
const dayFormat = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

function dayKey(item: Transaction) {
  const date = item.transaction_date ? new Date(item.transaction_date) : null;
  return date && !Number.isNaN(date.getTime()) ? localDateKey(date) : '';
}

function dayLabelWithKeys(key: string, todayKey: string, yesterdayKey: string) {
  if (!key) return 'Tanpa tanggal';
  if (key === todayKey) return 'Hari ini';
  if (key === yesterdayKey) return 'Kemarin';
  const [year, month, day] = key.split('-').map(Number);
  return dayFormat.format(new Date(year, month - 1, day));
}

interface DisplayRow {
  item: Transaction;
  title: string;
  meta: string;
  type: TransactionKind | undefined;
  amount: number;
  headerLabel: string | null;
  first: boolean;
  last: boolean;
}

const TransactionRow = memo(function TransactionRow({
  entry,
  index,
  onPress,
}: {
  entry: DisplayRow;
  index: number;
  onPress: (id: string) => void;
}) {
  const { colors, formatNumber } = useTheme();
  const { item, title, meta, type, amount, headerLabel, first, last } = entry;
  return (
    <View>
      {headerLabel !== null && (
        <Text accessibilityRole="header" style={[styles.day, { color: colors.textSecondary }, index > 0 && styles.dayGap]}>
          {headerLabel}
        </Text>
      )}
      <Pressable
        style={({ pressed }) => [styles.item, {
          backgroundColor: pressed ? colors.bgInput : colors.bgCard,
          borderTopLeftRadius: first ? radius.card : 0, borderTopRightRadius: first ? radius.card : 0,
          borderBottomLeftRadius: last ? radius.card : 0, borderBottomRightRadius: last ? radius.card : 0,
        }, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${type === 'income' ? 'pemasukan' : 'pengeluaran'} ${formatNumber(amount)} rupiah, ${item.accounts?.name ?? ''}. Ketuk untuk mengubah atau menghapus.`}
        onPress={() => onPress(item.id)}
      >
        <CategoryIcon name={item.categories?.name} type={type} />
        <View style={styles.itemDetails}>
          <Text style={[styles.entryTitle, { color: colors.textPrimary }]} numberOfLines={1}>{title}</Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>{meta}</Text>
        </View>
        <Text style={[styles.amount, { color: type === 'income' ? colors.green : colors.red }]}>{type === 'income' ? '+' : type === 'expense' ? '−' : ''}{formatNumber(amount)}</Text>
      </Pressable>
    </View>
  );
});

type Props = NativeStackScreenProps<HomeStackParamList, 'TransactionsList'>;

export default function TransactionsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors } = useTheme();
  const userId = user?.id;
  const initialFilter = JSON.stringify([userId, null, '', null]);
  const initialPage = getCachedTransactions(userId, { accountId: null, kind: null }, pageSize);
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [account, setAccount] = useState<string | null>(null);
  const [kind, setKind] = useState<TransactionKind | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<Transaction[]>(() => initialPage?.rows ?? []);
  const [loading, setLoading] = useState(() => !initialPage);
  const [finishedFilter, setFinishedFilter] = useState<string | null>(() => (initialPage ? initialFilter : null));
  const [next, setNext] = useState<PageCursor | null>(() => initialPage?.next ?? null);
  const [error, setError] = useState('');
  const [walletError, setWalletError] = useState('');
  const [retry, setRetry] = useState(0);
  const pagePending = useRef(false);
  const forceRetryRef = useRef(false);
  const scope = useRef<AbortController | null>(null);
  const filter = JSON.stringify([userId, account, search, kind]);
  const finishedFilterRef = useRef(finishedFilter);
  finishedFilterRef.current = finishedFilter;

  const loadPage = useCallback(async (signal: AbortSignal, cursor?: PageCursor | null, force?: boolean) => {
    if (!userId || pagePending.current) return;
    pagePending.current = true;
    const scopeFilter = { accountId: account, kind };
    const cachedFirstPage = !cursor && !search && !force ? getCachedTransactions(userId, scopeFilter, pageSize) : null;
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
      if (search) {
        // Firestore has no substring search; a personal ledger is small enough to match on the device.
        const needle = search.toLocaleLowerCase('id-ID');
        page = (await fetchAllTransactions(userId, scopeFilter, { force })).filter((item) =>
          [item.notes, item.categories?.name, item.accounts?.name].some((text) => text?.toLocaleLowerCase('id-ID').includes(needle)));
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
  }, [userId, account, search, kind, filter]);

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
    return currentRows.map((item, index) => {
      const key = keys[index];
      const first = index === 0 || keys[index - 1] !== key;
      const last = index === currentRows.length - 1 || keys[index + 1] !== key;
      return {
        item,
        title: item.notes || item.categories?.name || 'Transaksi lama',
        meta: [item.notes ? item.categories?.name : null, item.accounts?.name ?? 'Dompet belum diketahui'].filter(Boolean).join(' · '),
        type: item.categories?.type,
        amount: Math.abs(Number(item.amount)),
        headerLabel: first ? dayLabelWithKeys(key, todayKey, yesterdayKey) : null,
        first,
        last,
      };
    });
  }, [currentRows]);

  const openTransaction = useCallback((id: string) => {
    navigation.push('TransactionForm', { transactionId: id });
  }, [navigation]);

  const keyExtractor = useCallback((entry: DisplayRow) => entry.item.id, []);
  const renderRow = useCallback(({ item: entry, index }: { item: DisplayRow; index: number }) => (
    <TransactionRow entry={entry} index={index} onPress={openTransaction} />
  ), [openTransaction]);

  const filtered = !!(account || search || kind);
  const clear = () => { setAccount(null); setKind(null); setSearchInput(''); setSearch(''); };
  const handleRetry = () => { forceRetryRef.current = true; setRetry((id) => id + 1); };
  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgPrimary }]}>
      <ScreenHeader
        title="Riwayat"
        onBack={navigation.getState().index > 0 ? () => navigation.goBack() : undefined}
        action={(
          <Pressable accessibilityRole="button" accessibilityLabel="Catat transaksi manual" onPress={() => navigation.push('TransactionForm', { capture: 'manual', at: Date.now() })} style={({ pressed }) => [styles.addButton, { backgroundColor: pressed ? colors.accentSoft : colors.bgCard }]}>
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
        initialNumToRender={15}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews={Platform.OS !== 'web'}
        ListHeaderComponent={(
          <View style={styles.filters}>
            <View style={[styles.search, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
              <Search size={18} color={colors.textMuted} />
              <TextInput
                accessibilityLabel="Cari catatan, kategori, atau dompet"
                placeholder="Cari catatan atau kategori"
                placeholderTextColor={colors.textMuted}
                value={searchInput}
                onChangeText={setSearchInput}
                onSubmitEditing={applySearch}
                onBlur={applySearch}
                returnKeyType="search"
                maxLength={100}
                style={[styles.searchInput, { color: colors.textPrimary }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
              />
              {!!searchInput && (
                <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian" onPress={() => { setSearchInput(''); setSearch(''); }} hitSlop={8}>
                  <X size={18} color={colors.textMuted} />
                </Pressable>
              )}
            </View>
            <View style={[styles.segment, { backgroundColor: colors.bgCard }]} accessibilityRole="radiogroup">
              {([[null, 'Semua'], ['income', 'Pemasukan'], ['expense', 'Pengeluaran']] as const).map(([value, label]) => {
                const selected = kind === value;
                return (
                  <Pressable key={label} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setKind(value)} style={[styles.segmentItem, selected && { backgroundColor: colors.accent }]}>
                    <Text style={[styles.segmentText, { color: selected ? colors.onAccent : colors.textSecondary }]}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
            {wallets.length > 1 && (
              <View style={financeStyles.choices}>
                <Choice label="Semua dompet" selected={!account} onPress={() => setAccount(null)} />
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
            {!!walletError && <InlineNotice message={walletError} onRetry={handleRetry} />}
            {!!error && <InlineNotice message={error} onRetry={handleRetry} />}
          </View>
        )}
        ListEmptyComponent={loading ? <ActivityIndicator accessibilityLabel="Memuat transaksi" color={colors.accent} /> : error ? null : (
          <View style={[styles.empty, { backgroundColor: colors.bgCard }]}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{filtered ? 'Tidak ada yang cocok' : 'Belum ada transaksi'}</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{filtered ? 'Ubah atau bersihkan filter untuk melihat transaksi lain.' : 'Ketuk tombol + di bawah untuk merekam suara atau memotret struk.'}</Text>
            {filtered ? <ActionButton label="Bersihkan filter" onPress={clear} variant="secondary" /> : <ActionButton label="Ketik manual" onPress={() => navigation.push('TransactionForm', { capture: 'manual', at: Date.now() })} />}
          </View>
        )}
        ListFooterComponent={displayRows.length ? (
          loading ? <ActivityIndicator style={styles.footer} accessibilityLabel="Memuat transaksi" color={colors.accent} /> : next && !error ? (
            <View style={styles.footer}>
              <ActionButton label="Muat berikutnya" variant="secondary" onPress={() => {
                if (scope.current) void loadPage(scope.current.signal, next);
              }} />
            </View>
          ) : null
        ) : null}
      />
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
  segmentItem: { flex: 1, minHeight: 40, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: fonts.bold, fontSize: 13.5 },
  day: { fontFamily: fonts.bold, fontSize: 14, marginBottom: 8, marginLeft: 4 },
  dayGap: { marginTop: 18 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 68 },
  itemDetails: { gap: 2, minWidth: 0, flex: 1 },
  entryTitle: { fontSize: 15, fontFamily: fonts.semibold },
  meta: { fontSize: 12.5, fontFamily: fonts.regular },
  amount: { fontFamily: fonts.bold, fontSize: 14.5, fontVariant: ['tabular-nums'] },
  empty: { gap: 10, padding: 18, borderRadius: radius.card },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 17 },
  footer: { marginTop: 16 },
});
