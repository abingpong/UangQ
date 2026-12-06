import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { RotateCcw, Sparkles, Trash2 } from 'lucide-react-native';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import { CategoryIcon } from '../components/CategoryIcon';
import DatePickerField from '../components/DatePickerField';
import { ProviderLogo } from '../components/ProviderLogo';
import QuickCapture from '../components/QuickCapture';
import type { CaptureMode } from '../components/QuickCapture';
import type { ReceiptImage, TransactionDraft } from '../lib/capture';
import { fonts, radius } from '../constants/type';
import { resolveProvider } from '../constants/theme';
import { useCategories } from '../context/CategoriesContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { StaleDataError, deleteTransaction, fetchTransaction, fetchWallets, getCachedTransactions, getCachedWallets, saveTransaction } from '../lib/financeData';
import type { SaveRequest, Transaction, TransactionKind, Wallet } from '../lib/financeData';
import { localDateKey, parseRupiah, transactionTimestamp } from '../lib/transactionInput';
import { QUICK_NOTES, addQuickRupiah, appendThousands, formatLiveRupiahInput, frequentCategories } from '../lib/uxHelpers';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'TransactionForm'>;

interface Draft {
  type: TransactionKind;
  accountId: string;
  category: string;
  amount: string;
  notes: string;
  date: string;
}

export default function TransactionFormScreen({ navigation, route }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const { expense: expenseCategories, income: incomeCategories } = useCategories();
  const userId = user?.id;
  const transactionId = route.params?.transactionId;
  const captureMode = route.params?.capture;
  const initialReceipt = route.params?.receipt;
  const duplicateFrom = route.params?.duplicateFrom;
  const captureKey = route.params?.at ?? 0;
  const cachedWallets = getCachedWallets(userId);
  const [wallets, setWallets] = useState<Wallet[]>(() => cachedWallets ?? []);
  const [draft, setDraft] = useState<Draft>(() => ({
    type: duplicateFrom?.type ?? 'expense',
    accountId: duplicateFrom?.accountId || cachedWallets?.find((wallet) => !wallet.archived_at)?.id || '',
    category: duplicateFrom?.category ?? '',
    amount: duplicateFrom?.amount ? formatNumber(duplicateFrom.amount) : '',
    notes: duplicateFrom?.notes ?? '',
    date: localDateKey(new Date()),
  }));
  const [original, setOriginal] = useState<Transaction | null>(null);
  const [captured, setCaptured] = useState<{ kind: CaptureMode; draft: TransactionDraft } | null>(null);
  const [manualOverride, setManualOverride] = useState(false);
  const [redoKey, setRedoKey] = useState(0);
  const [redoReceipt, setRedoReceipt] = useState<ReceiptImage | undefined>(undefined);
  const [lastReceipt, setLastReceipt] = useState<ReceiptImage | undefined>(initialReceipt);
  const [forceAiRedo, setForceAiRedo] = useState(false);
  const [loading, setLoading] = useState(() => Boolean(transactionId || !cachedWallets));
  const [loadError, setLoadError] = useState('');
  const [loadVersion, setLoadVersion] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [retryRequest, setRetryRequest] = useState<SaveRequest | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const inFlight = useRef(false);
  const focused = useRef(false);
  const hydrated = useRef<string | undefined>(undefined);
  const enterAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (!active) return;
      if (reduce) {
        enterAnim.setValue(1);
        return;
      }
      enterAnim.setValue(0);
      Animated.timing(enterAnim, {
        toValue: 1,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    });
    return () => { active = false; };
  }, [captureKey, transactionId, enterAnim]);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    const controller = new AbortController();
    if (userId) {
      const hasCached = Boolean(getCachedWallets(userId));
      if (transactionId || !hasCached) setLoading(true);
      setLoadError('');
      const getTransaction = transactionId && hydrated.current !== transactionId
        ? fetchTransaction(userId, transactionId).then((entry) => {
          if (!entry) throw new StaleDataError('Transaksi tidak ditemukan.');
          return entry;
        })
        : Promise.resolve(null);

      Promise.all([fetchWallets(userId, controller.signal), getTransaction]).then(([walletData, entry]) => {
        if (controller.signal.aborted) return;
        setWallets(walletData);
        if (entry) {
          setOriginal(entry);
          hydrated.current = entry.id;
          const date = entry.transaction_date ? new Date(entry.transaction_date) : null;
          setDraft({
            amount: formatNumber(entry.amount),
            type: entry.categories?.type ?? 'expense',
            category: entry.categories?.name ?? '',
            accountId: entry.account_id ?? '',
            notes: entry.notes ?? '',
            date: date && !Number.isNaN(date.getTime()) ? localDateKey(date) : '',
          });
        } else {
          setDraft((previous) => previous.accountId ? previous : { ...previous, accountId: walletData.find((wallet) => !wallet.archived_at)?.id ?? '' });
        }
      }).catch((reason) => {
        if (!controller.signal.aborted) setLoadError(reason instanceof StaleDataError ? 'Transaksi ini sudah dihapus.' : 'Formulir belum bisa dimuat. Periksa koneksi lalu coba lagi.');
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }
    return () => { focused.current = false; controller.abort(); };
  }, [userId, transactionId, loadVersion]));

  const eligibleWallets = wallets.filter((wallet) => !wallet.archived_at || wallet.id === original?.account_id);
  const categories = useMemo(() => {
    const base = [...(draft.type === 'expense' ? expenseCategories : incomeCategories)];
    if (original?.categories?.type === draft.type && !base.includes(original.categories.name)) base.unshift(original.categories.name);
    return base;
  }, [draft.type, expenseCategories, incomeCategories, original]);
  const topCategories = useMemo(
    () => frequentCategories(getCachedTransactions(userId, {}, 40)?.rows ?? [], draft.type, categories, 4),
    [userId, draft.type, categories],
  );
  const locked = !saved && (saving || !!retryRequest);
  const input = [financeStyles.input, { color: colors.textPrimary, backgroundColor: colors.bgInput, borderColor: colors.border }];
  const label = [financeStyles.label, { color: colors.textPrimary }];

  // A fresh capture or duplicate request resets the transient state cleanly.
  useEffect(() => {
    setCaptured(null);
    setManualOverride(false);
    setRedoReceipt(undefined);
    setLastReceipt(initialReceipt);
    setForceAiRedo(false);
    setRedoKey(0);
    if (!transactionId && duplicateFrom) {
      setDraft({
        type: duplicateFrom.type,
        accountId: duplicateFrom.accountId || cachedWallets?.find((wallet) => !wallet.archived_at)?.id || '',
        category: duplicateFrom.category,
        amount: duplicateFrom.amount ? formatNumber(duplicateFrom.amount) : '',
        notes: duplicateFrom.notes,
        date: localDateKey(new Date()),
      });
    }
  }, [captureKey, initialReceipt, duplicateFrom, transactionId]);

  const dedicatedMode: CaptureMode | undefined = captureMode === 'voice'
    ? 'voice'
    : captureMode === 'receipt' || captureMode === 'library'
      ? 'receipt'
      : undefined;
  const isCaptureStage = !transactionId && !duplicateFrom && !captured && !manualOverride && !!dedicatedMode;
  const headerTitle = transactionId
    ? t('tx_titleEdit')
    : isCaptureStage
      ? (dedicatedMode === 'voice' ? t('tx_titleVoice') : t('tx_titleReceipt'))
      : captured
        ? t('tx_titleConfirm')
        : duplicateFrom
          ? t('tx_titleDuplicate')
          : t('tx_titleNew');

  usePreventRemove(locked, () => setError('Selesaikan penyimpanan sebelum menutup formulir.'));

  useEffect(() => {
    if (saved && focused.current) navigation.goBack();
  }, [saved, navigation]);

  useEffect(() => {
    if (!locked || Platform.OS !== 'web') return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [locked]);

  function applyCapture(result: TransactionDraft, kind: CaptureMode) {
    const names = result.type === 'expense' ? expenseCategories : incomeCategories;
    setError('');
    setDraft((previous) => ({
      ...previous,
      type: result.type,
      amount: result.amount ? formatNumber(result.amount) : previous.amount,
      notes: result.note || previous.notes,
      category: result.category && names.includes(result.category) ? result.category : previous.type === result.type ? previous.category : '',
      accountId: result.walletId && eligibleWallets.some((wallet) => wallet.id === result.walletId) ? result.walletId : previous.accountId,
      date: result.date ?? previous.date,
    }));
    setCaptured({ kind, draft: result });
  }

  function update(patch: Partial<Draft>) {
    setError('');
    setDraft((previous) => ({ ...previous, ...patch }));
  }

  async function remove() {
    if (!transactionId || !userId || inFlight.current) return;
    let restoreReq: SaveRequest | null = null;
    if (original?.account_id && original.categories?.name && original.categories?.type) {
      try {
        restoreReq = {
          id: randomUUID(),
          isNew: true,
          accountId: original.account_id,
          category: original.categories.name,
          type: original.categories.type,
          amount: Math.abs(Number(original.amount)),
          notes: original.notes ?? null,
          date: original.transaction_date ? new Date(original.transaction_date) : new Date(),
        };
      } catch {
        restoreReq = null;
      }
    }
    inFlight.current = true;
    setDeleting(true);
    try {
      await deleteTransaction(userId!, transactionId);
      setConfirmDelete(false);
      showToast(
        t('toast_txDeleted'),
        'info',
        restoreReq
          ? {
            label: t('toast_undo'),
            onPress: async () => {
              try {
                await saveTransaction(userId!, restoreReq);
                showToast(t('toast_txRestored'));
              } catch {
                showToast(t('toast_undoFailed'), 'error');
              }
            },
          }
          : undefined,
      );
      setSaved(true);
    } catch {
      setConfirmDelete(false);
      setError('Penghapusan gagal. Periksa koneksi lalu coba lagi.');
    } finally {
      inFlight.current = false;
      if (focused.current) setDeleting(false);
    }
  }

  async function save() {
    if (saved || inFlight.current || !userId || loading || loadError) return;
    let request = retryRequest;
    if (!request) {
      const amount = parseRupiah(draft.amount);
      const date = transactionTimestamp(draft.date, new Date(), original?.transaction_date ?? undefined);
      if (amount === null) return setError('Masukkan nominal Rupiah bulat yang lebih besar dari nol.');
      if (!eligibleWallets.some((wallet) => wallet.id === draft.accountId)) return setError('Pilih dompet untuk transaksi ini.');
      if (!draft.category) return setError('Pilih kategori transaksi.');
      if (!date) return setError('Masukkan tanggal yang valid dalam format YYYY-MM-DD, paling lambat hari ini.');
      let id = transactionId;
      if (!id) {
        try {
          id = randomUUID();
        } catch {
          return setError('Penyimpanan memerlukan koneksi HTTPS atau aplikasi UangQ. Draf tetap tersedia.');
        }
      }
      request = {
        id,
        isNew: !transactionId,
        accountId: draft.accountId,
        category: draft.category,
        type: draft.type,
        amount,
        notes: draft.notes.trim() || null,
        date: new Date(date),
      };
    }

    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      await saveTransaction(userId, request);
      if (!focused.current) return;
      setRetryRequest(null);
      showToast(`${request.type === 'income' ? 'Pemasukan' : 'Pengeluaran'} Rp${formatNumber(request.amount)} tersimpan.`);
      setSaved(true);
    } catch (reason) {
      if (!focused.current) return;
      const code = (reason as { code?: string })?.code;
      if (reason instanceof StaleDataError) {
        setRetryRequest(null);
        setError(`${reason.message} Periksa isian sebelum mencoba lagi.`);
      } else if (code === 'permission-denied' || code === 'invalid-argument') {
        setRetryRequest(null);
        setError('Transaksi ditolak server. Periksa nominal, tanggal, dan dompet, lalu coba lagi.');
      } else {
        // Offline or timed out: keep the same request (same id) so a retry records it once.
        setRetryRequest(request);
        setError('Koneksi terputus sebelum hasil penyimpanan diterima. Coba simpan ulang.');
      }
    } finally {
      inFlight.current = false;
      if (focused.current) setSaving(false);
    }
  }

  return (
    <SafeAreaView style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <Animated.View
        style={[
          financeStyles.screen,
          {
            opacity: enterAnim,
            transform: [{ translateY: enterAnim.interpolate({ inputRange: [0, 1], outputRange: [44, 0] }) }],
          },
        ]}
      >
        <ScreenHeader title={headerTitle} onBack={() => navigation.goBack()} />
        <KeyboardAvoidingView style={financeStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={[financeStyles.content, styles.form]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
          {isCaptureStage ? (
            <QuickCapture
              key={`${captureKey}-${redoKey}`}
              userId={userId}
              wallets={eligibleWallets}
              focusedMode={dedicatedMode}
              autoStart={captureMode === 'manual' ? undefined : captureMode}
              initialReceipt={redoReceipt ?? initialReceipt}
              forceAi={forceAiRedo}
              onReceiptAsset={setLastReceipt}
              disabled={locked}
              categories={{ income: incomeCategories, expense: expenseCategories }}
              onDraft={applyCapture}
              onCancel={() => navigation.goBack()}
              onSwitchManual={() => setManualOverride(true)}
            />
          ) : loading ? <ActivityIndicator accessibilityLabel="Memuat formulir" color={colors.accent} /> : loadError ? (
            <InlineNotice message={loadError} onRetry={() => setLoadVersion((version) => version + 1)} />
          ) : (
            <>
              {!transactionId && !duplicateFrom && !captured && !manualOverride && captureMode !== 'manual' && (
                <QuickCapture
                  key={captureKey}
                  userId={userId}
                  wallets={eligibleWallets}
                  forceAi={forceAiRedo}
                  onReceiptAsset={setLastReceipt}
                  disabled={locked}
                  categories={{ income: incomeCategories, expense: expenseCategories }}
                  onDraft={applyCapture}
                />
              )}
              {captured && (
                <View style={[styles.captured, { backgroundColor: captured.draft.confidence === 'low' || captured.draft.amount === null ? colors.redBg : colors.greenBg }]}>
                  <Sparkles size={18} color={captured.draft.confidence === 'low' || captured.draft.amount === null ? colors.red : colors.green} />
                  <View style={styles.capturedText}>
                    <Text accessibilityLiveRegion="polite" style={[styles.capturedTitle, { color: colors.textPrimary }]}>
                      {captured.draft.amount === null
                        ? 'Nominal belum terbaca. Isi nominalnya, lalu periksa kolom lain.'
                        : captured.draft.confidence === 'low'
                          ? `Terisi ${captured.draft.source === 'local' ? 'lokal ' : ''}dari ${captured.kind === 'receipt' ? 'nota' : 'suara'}, tetapi kurang yakin. Periksa nominal dan kategori.`
                          : `Terisi ${captured.draft.source === 'local' ? 'lokal ' : 'AI '}dari ${captured.kind === 'receipt' ? 'nota' : 'suara'}${captured.draft.source === 'local' ? ' (0 kuota AI)' : ''}. Periksa lalu simpan.`}
                    </Text>
                    {!!captured.draft.transcript && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>“{captured.draft.transcript}”</Text>}
                    {!!captured.draft.merchant && captured.kind === 'receipt' && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{captured.draft.merchant}</Text>}
                  </View>
                  {!locked && (
                    <View style={styles.capturedActions}>
                      {captured.kind === 'receipt' && captured.draft.source === 'local' && lastReceipt && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Bantu baca nota dengan AI"
                          onPress={() => {
                            setRedoReceipt(lastReceipt);
                            setForceAiRedo(true);
                            setCaptured(null);
                            setManualOverride(false);
                            setRedoKey((k) => k + 1);
                          }}
                          hitSlop={6}
                          style={[styles.aiAssistBtn, { backgroundColor: colors.bgCard, borderColor: colors.accent }]}
                        >
                          <Sparkles size={13} color={colors.accent} />
                          <Text style={[styles.aiAssistText, { color: colors.accent }]}>Bantu AI</Text>
                        </Pressable>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={captured.kind === 'receipt' ? 'Foto nota lagi' : 'Rekam ulang'}
                        onPress={() => {
                          setForceAiRedo(false);
                          setRedoReceipt(undefined);
                          setCaptured(null);
                          setManualOverride(false);
                          setRedoKey((k) => k + 1);
                        }}
                        hitSlop={8}
                        style={[styles.redo, { backgroundColor: colors.bgCard }]}
                      >
                        <RotateCcw size={16} color={colors.textPrimary} />
                      </Pressable>
                    </View>
                  )}
                </View>
              )}
              <Card style={styles.amountBox}>
                <View style={[styles.segment, { backgroundColor: colors.bgInput }]} accessibilityRole="radiogroup">
                  {(['expense', 'income'] as const).map((kind) => {
                    const selected = draft.type === kind;
                    return (
                      <Pressable
                        key={kind}
                        accessibilityRole="radio"
                        accessibilityState={{ selected, disabled: locked }}
                        disabled={locked}
                        onPress={() => { if (!selected) update({ type: kind, category: '' }); }}
                        style={[styles.segmentItem, selected && { backgroundColor: kind === 'expense' ? colors.red : colors.green }]}
                      >
                        <Text style={[styles.segmentText, { color: selected ? (colors.dark ? '#170A12' : '#FFFFFF') : colors.textSecondary }]}>{kind === 'expense' ? 'Pengeluaran' : 'Pemasukan'}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>Nominal</Text>
                <View style={styles.amountRow}>
                  <Text style={[styles.amountPrefix, { color: draft.type === 'income' ? colors.green : colors.red }]}>{draft.type === 'expense' ? '−Rp' : '+Rp'}</Text>
                  <TextInput
                    accessibilityLabel="Nominal dalam Rupiah"
                    value={draft.amount}
                    onChangeText={(raw) => update({ amount: formatLiveRupiahInput(raw) })}
                    maxLength={26}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.amountInput, { color: colors.textPrimary }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
                    editable={!locked}
                  />
                </View>
                <View style={styles.quickAmtRow}>
                  {([
                    ['+10rb', () => update({ amount: addQuickRupiah(draft.amount, 10_000) })],
                    ['+25rb', () => update({ amount: addQuickRupiah(draft.amount, 25_000) })],
                    ['+50rb', () => update({ amount: addQuickRupiah(draft.amount, 50_000) })],
                    ['+100rb', () => update({ amount: addQuickRupiah(draft.amount, 100_000) })],
                    ['000', () => update({ amount: appendThousands(draft.amount) })],
                  ] as const).map(([chipLabel, onTap]) => (
                    <Pressable
                      key={chipLabel}
                      accessibilityRole="button"
                      disabled={locked}
                      onPress={onTap}
                      style={({ pressed }) => [
                        styles.quickAmtChip,
                        {
                          backgroundColor: pressed ? colors.accentSoft : colors.bgInput,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.quickAmtText, { color: colors.accent, fontFamily: colors.fontBold }]}>{chipLabel}</Text>
                    </Pressable>
                  ))}
                </View>
              </Card>
              <View style={financeStyles.field}>
                <Text style={label}>Kategori</Text>
                {topCategories.length > 0 && (
                  <View style={styles.freqWrap}>
                    <Text style={[styles.freqLabel, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>Sering dipakai:</Text>
                    <View style={financeStyles.choices}>
                      {topCategories.map((catName) => (
                        <Choice
                          key={catName}
                          label={catName}
                          selected={draft.category === catName}
                          disabled={locked}
                          onPress={() => update({ category: catName })}
                        />
                      ))}
                    </View>
                  </View>
                )}
                <View style={styles.grid}>
                  {categories.map((name, position) => {
                    const selected = draft.category === name;
                    return (
                      <Pressable
                        key={name}
                        accessibilityRole="button"
                        accessibilityLabel={name}
                        accessibilityState={{ selected, disabled: locked }}
                        disabled={locked}
                        onPress={() => update({ category: name })}
                        style={[styles.cat, position % 4 !== 3 && styles.catGap, { backgroundColor: selected ? colors.accentSoft : colors.bgCard, borderColor: selected ? colors.accent : 'transparent' }]}
                      >
                        <CategoryIcon name={name} type={draft.type} size={32} />
                        <Text numberOfLines={2} style={[styles.catText, { color: selected ? colors.accent : colors.textPrimary }]}>{name}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={financeStyles.field}>
                <Text style={label}>Dompet</Text>
                {eligibleWallets.length ? (
                  <View style={financeStyles.choices}>
                    {eligibleWallets.map((wallet) => {
                      const provider = resolveProvider(wallet.provider_code, wallet.name);
                      return (
                        <Choice
                          key={wallet.id}
                          swatch={walletColor(wallets.findIndex((item) => item.id === wallet.id))}
                          leading={provider ? <ProviderLogo code={provider.code} size={22} /> : undefined}
                          label={wallet.archived_at ? `${wallet.name} · Arsip` : wallet.name}
                          selected={draft.accountId === wallet.id}
                          disabled={locked}
                          onPress={() => update({ accountId: wallet.id })}
                        />
                      );
                    })}
                  </View>
                ) : (
                  <>
                    <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Buat dompet untuk mencatat transaksi pertama.</Text>
                    <ActionButton label="Buka dompet" onPress={() => navigation.push('Accounts')} variant="secondary" />
                  </>
                )}
              </View>
              <DatePickerField
                label="Tanggal"
                value={draft.date}
                onChange={(date) => update({ date })}
                maxDate={localDateKey(new Date())}
                disabled={locked}
              />
              <View style={financeStyles.field}>
                <Text style={label}>Catatan (opsional)</Text>
                <TextInput accessibilityLabel="Catatan transaksi" multiline maxLength={300} value={draft.notes} onChangeText={(notes) => update({ notes })} placeholder="Makan siang" placeholderTextColor={colors.textMuted} style={input} editable={!locked} />
                <View style={styles.quickAmtRow}>
                  {QUICK_NOTES[draft.type].map((preset) => (
                    <Pressable
                      key={preset}
                      accessibilityRole="button"
                      disabled={locked}
                      onPress={() => update({ notes: preset })}
                      style={({ pressed }) => [
                        styles.quickAmtChip,
                        {
                          backgroundColor: draft.notes === preset || pressed ? colors.accentSoft : colors.bgCard,
                          borderColor: draft.notes === preset ? colors.accent : colors.border,
                        },
                      ]}
                    >
                      <Text style={[styles.quickAmtText, { color: draft.notes === preset ? colors.accent : colors.textSecondary, fontFamily: colors.fontSemibold }]}>{preset}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {!!error && <InlineNotice message={error} />}
            </>
          )}
        </ScrollView>
        {!isCaptureStage && !loading && !loadError && (
          <View
            style={[
              styles.stickyFooter,
              {
                backgroundColor: colors.bgModal,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <View style={styles.stickyRow}>
              <View style={styles.stickySummary}>
                <Text numberOfLines={1} style={[styles.stickyAmount, { color: draft.type === 'income' ? colors.green : colors.red, fontFamily: colors.fontBold }]}>
                  {draft.type === 'income' ? '+' : '−'}Rp{draft.amount || '0'}
                </Text>
                <Text numberOfLines={1} style={[styles.stickyMeta, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>
                  {[draft.category || 'Pilih kategori', eligibleWallets.find((w) => w.id === draft.accountId)?.name].filter(Boolean).join(' · ')}
                </Text>
              </View>
              {!!transactionId && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hapus transaksi"
                  disabled={locked || deleting}
                  onPress={() => setConfirmDelete(true)}
                  style={[styles.trashBtn, { backgroundColor: colors.redBg, borderColor: colors.red }]}
                >
                  <Trash2 size={18} color={colors.red} />
                </Pressable>
              )}
              <ActionButton
                size="sm"
                label={saving ? t('common_saving') : retryRequest ? t('tx_saveRetry') : t('tx_save')}
                onPress={save}
                disabled={saving || deleting || (!retryRequest && !eligibleWallets.length)}
              />
            </View>
          </View>
        )}
        </KeyboardAvoidingView>
      </Animated.View>
      {confirmDelete && <ConfirmDialog title="Hapus transaksi?" message="Transaksi akan dihapus dan saldo dompet dihitung kembali." action="Hapus transaksi" busy={deleting} onConfirm={remove} onCancel={() => setConfirmDelete(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { paddingBottom: 24 },
  captured: { flexDirection: 'row', gap: 10, padding: 12, borderRadius: radius.control + 2, alignItems: 'flex-start' },
  capturedText: { flex: 1, gap: 3 },
  capturedTitle: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 19 },
  capturedActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiAssistBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 32, borderRadius: 999, borderWidth: 1 },
  aiAssistText: { fontFamily: fonts.bold, fontSize: 11.5 },
  redo: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  amountBox: { gap: 6, padding: 13 },
  segment: { flexDirection: 'row', borderRadius: radius.chip, padding: 3 },
  segmentItem: { flex: 1, minHeight: 36, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: fonts.bold, fontSize: 13.5 },
  amountLabel: { fontFamily: fonts.medium, fontSize: 12, marginTop: 4 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  amountPrefix: { fontFamily: fonts.bold, fontSize: 19 },
  amountInput: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.6, paddingVertical: 2, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  catGap: { marginRight: '2%' },
  cat: { width: '23.5%', minHeight: 72, borderRadius: radius.control, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 3, paddingVertical: 7 },
  catText: { fontFamily: fonts.semibold, fontSize: 11, textAlign: 'center', lineHeight: 13 },
  quickAmtRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  quickAmtChip: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: radius.chip, borderWidth: 1 },
  quickAmtText: { fontSize: 11.5 },
  freqWrap: { gap: 4, marginBottom: 2 },
  freqLabel: { fontSize: 11.5 },
  stickyFooter: { borderTopWidth: 1, paddingHorizontal: 14, paddingTop: 8 },
  stickyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stickySummary: { flex: 1, minWidth: 0, gap: 1 },
  stickyAmount: { fontSize: 14.5, fontVariant: ['tabular-nums'] },
  stickyMeta: { fontSize: 11 },
  trashBtn: { width: 42, height: 42, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
