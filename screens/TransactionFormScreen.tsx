import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { Calculator, Check, Maximize2, RotateCcw, Sparkles, Trash2 } from 'lucide-react-native';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import { CategoryIcon } from '../components/CategoryIcon';
import DatePickerField from '../components/DatePickerField';
import { ProviderLogo } from '../components/ProviderLogo';
import QuickCapture from '../components/QuickCapture';
import type { CaptureMeta, CaptureMode } from '../components/QuickCapture';
import ReceiptLightboxModal from '../components/ReceiptLightboxModal';
import VoiceAudioPreview from '../components/VoiceAudioPreview';
import type { ReceiptImage, TransactionDraft } from '../lib/capture';
import { nextRotationDeg } from '../lib/captureHelpers';
import { fonts, radius } from '../constants/type';
import { resolveProvider } from '../constants/theme';
import { useCategories } from '../context/CategoriesContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { evaluateAmountExpression, splitAmount } from '../lib/calculator';
import { StaleDataError, deleteTransaction, fetchTransaction, fetchWallets, getCachedTransactions, getCachedWallets, saveTransaction } from '../lib/financeData';
import type { SaveRequest, Transaction, TransactionKind, Wallet } from '../lib/financeData';
import { notifyError, notifySuccess, tapLight } from '../lib/haptics';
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
  const initialAccountId = route.params?.accountId;
  const captureKey = route.params?.at ?? 0;
  const cachedWallets = getCachedWallets(userId);
  const [wallets, setWallets] = useState<Wallet[]>(() => cachedWallets ?? []);
  const [draft, setDraft] = useState<Draft>(() => ({
    type: duplicateFrom?.type ?? 'expense',
    accountId: duplicateFrom?.accountId || initialAccountId || cachedWallets?.find((wallet) => !wallet.archived_at)?.id || '',
    category: duplicateFrom?.category ?? '',
    amount: duplicateFrom?.amount ? formatNumber(duplicateFrom.amount) : '',
    notes: duplicateFrom?.notes ?? '',
    date: localDateKey(new Date()),
  }));
  const [original, setOriginal] = useState<Transaction | null>(null);
  const [captured, setCaptured] = useState<{ kind: CaptureMode; draft: TransactionDraft; meta?: CaptureMeta } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [receiptRotation, setReceiptRotation] = useState<0 | 90 | 180 | 270 | null>(null);
  const [multiDrafts, setMultiDrafts] = useState<Array<{ draft: TransactionDraft; selected: boolean }>>([]);
  const [calcOpen, setCalcOpen] = useState(false);
  const [calcExpr, setCalcExpr] = useState('');
  const [manualOverride, setManualOverride] = useState(false);
  const [redoKey, setRedoKey] = useState(0);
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
    setLightboxOpen(false);
    setReceiptRotation(null);
    setMultiDrafts([]);
    setCalcOpen(false);
    setCalcExpr('');
    setManualOverride(false);
    setRedoKey(0);
    if (!transactionId && duplicateFrom) {
      setDraft({
        type: duplicateFrom.type,
        accountId: duplicateFrom.accountId || initialAccountId || cachedWallets?.find((wallet) => !wallet.archived_at)?.id || '',
        category: duplicateFrom.category,
        amount: duplicateFrom.amount ? formatNumber(duplicateFrom.amount) : '',
        notes: duplicateFrom.notes,
        date: localDateKey(new Date()),
      });
    } else if (!transactionId && initialAccountId) {
      setDraft((prev) => ({ ...prev, accountId: initialAccountId }));
    }
  }, [captureKey, initialReceipt, duplicateFrom, initialAccountId, transactionId]);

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

  function applyCapture(result: TransactionDraft, kind: CaptureMode, meta?: CaptureMeta) {
    const names = result.type === 'expense' ? expenseCategories : incomeCategories;
    setError('');
    setReceiptRotation(null);
    setDraft((previous) => ({
      ...previous,
      type: result.type,
      amount: result.amount ? formatNumber(result.amount) : previous.amount,
      notes: result.note || previous.notes,
      category: result.category && names.includes(result.category) ? result.category : previous.type === result.type ? previous.category : '',
      accountId: result.walletId && eligibleWallets.some((wallet) => wallet.id === result.walletId) ? result.walletId : previous.accountId,
      date: result.date ?? previous.date,
    }));
    setCaptured({ kind, draft: result, meta });
  }

  const confirmedReceipt: ReceiptImage | null = captured?.meta?.receipt
    ? { ...captured.meta.receipt, rotation: receiptRotation ?? captured.meta.receipt.rotation ?? 0 }
    : null;

  function applyMultiCapture(items: TransactionDraft[]) {
    setError('');
    setMultiDrafts(items.map((item) => ({ draft: item, selected: true })));
    setManualOverride(true);
  }

  async function saveMultiDrafts() {
    if (!userId || saving || inFlight.current) return;
    const chosen = multiDrafts.filter((item) => item.selected && item.draft.amount && item.draft.amount > 0);
    if (!chosen.length) return setError('Pilih minimal satu transaksi dengan nominal valid.');
    const fallbackWalletId = eligibleWallets[0]?.id ?? '';
    if (!fallbackWalletId) return setError('Pilih dompet untuk transaksi ini.');

    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      for (const { draft: item } of chosen) {
        const accountId = item.walletId && eligibleWallets.some((w) => w.id === item.walletId)
          ? item.walletId
          : (draft.accountId || fallbackWalletId);
        const category = item.category || (item.type === 'income' ? incomeCategories[0] : expenseCategories[0]) || 'Lainnya';
        const ts = transactionTimestamp(item.date || localDateKey(new Date()), new Date());
        await saveTransaction(userId, {
          id: randomUUID(),
          isNew: true,
          accountId,
          category,
          type: item.type,
          amount: item.amount!,
          notes: item.note || null,
          date: ts ? new Date(ts) : new Date(),
        });
      }
      notifySuccess();
      showToast(t('tx_multiSaved', { n: chosen.length }));
      setSaved(true);
    } catch {
      notifyError();
      setError('Sebagian transaksi gagal disimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      inFlight.current = false;
      if (focused.current) setSaving(false);
    }
  }

  function applyCalculator() {
    const result = evaluateAmountExpression(calcExpr);
    if (result === null) {
      notifyError();
      setError(t('tx_calcInvalid'));
      return;
    }
    tapLight();
    update({ amount: formatNumber(result) });
    setCalcExpr(formatNumber(result));
    setCalcOpen(false);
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
      notifySuccess();
      showToast(`${request.type === 'income' ? t('tx_income') : t('tx_expense')} Rp${formatNumber(request.amount)} tersimpan.`);
      setSaved(true);
    } catch (reason) {
      if (!focused.current) return;
      notifyError();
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
              initialReceipt={initialReceipt}
              disabled={locked}
              categories={{ income: incomeCategories, expense: expenseCategories }}
              onDraft={applyCapture}
              onMultiDraft={applyMultiCapture}
              onCancel={() => navigation.goBack()}
              onSwitchManual={() => setManualOverride(true)}
            />
          ) : loading ? <ActivityIndicator accessibilityLabel="Memuat formulir" color={colors.accent} /> : loadError ? (
            <InlineNotice message={loadError} onRetry={() => setLoadVersion((version) => version + 1)} />
          ) : (
            <>
              {!transactionId && !duplicateFrom && !captured && multiDrafts.length === 0 && !manualOverride && captureMode !== 'manual' && (
                <QuickCapture
                  key={captureKey}
                  userId={userId}
                  wallets={eligibleWallets}
                  disabled={locked}
                  categories={{ income: incomeCategories, expense: expenseCategories }}
                  onDraft={applyCapture}
                  onMultiDraft={applyMultiCapture}
                />
              )}
              {multiDrafts.length >= 2 && (
                <Card style={styles.multiCard}>
                  <View style={styles.multiHeader}>
                    <Sparkles size={17} color={colors.accent} />
                    <Text style={[styles.capturedTitle, { flex: 1, color: colors.textPrimary }]}>
                      {t('tx_multiTitle', { n: multiDrafts.length })}
                    </Text>
                    <Pressable accessibilityRole="button" onPress={() => setMultiDrafts([])} hitSlop={8}>
                      <Text style={[styles.quickAmtText, { color: colors.textSecondary, fontFamily: colors.fontSemibold }]}>{t('common_close')}</Text>
                    </Pressable>
                  </View>
                  {multiDrafts.map((entry, idx) => (
                    <Pressable
                      key={`${idx}-${entry.draft.transcript}`}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: entry.selected }}
                      onPress={() => {
                        tapLight();
                        setMultiDrafts((prev) => prev.map((item, i) => (i === idx ? { ...item, selected: !item.selected } : item)));
                      }}
                      style={[styles.multiRow, { borderColor: entry.selected ? colors.accent : colors.border, backgroundColor: entry.selected ? colors.accentSoft : colors.bgInput }]}
                    >
                      <View style={[styles.multiCheck, { backgroundColor: entry.selected ? colors.accent : 'transparent', borderColor: entry.selected ? colors.accent : colors.textMuted }]}>
                        {entry.selected && <Check size={12} color={colors.onAccent} strokeWidth={3} />}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={[styles.capturedTitle, { color: colors.textPrimary }]}>
                          {entry.draft.note || entry.draft.category || 'Transaksi'}
                        </Text>
                        <Text numberOfLines={1} style={[financeStyles.muted, { color: colors.textSecondary }]}>
                          {entry.draft.category || 'Lainnya'}
                        </Text>
                      </View>
                      <Text style={[styles.stickyAmount, { color: entry.draft.type === 'income' ? colors.green : colors.red, fontFamily: colors.fontBold }]}>
                        {entry.draft.type === 'income' ? '+' : '−'}Rp{formatNumber(entry.draft.amount ?? 0)}
                      </Text>
                    </Pressable>
                  ))}
                  <ActionButton
                    label={saving ? t('common_saving') : t('tx_multiSaveAll', { n: multiDrafts.filter((d) => d.selected).length })}
                    onPress={saveMultiDrafts}
                    disabled={saving || !eligibleWallets.length}
                  />
                </Card>
              )}
              {captured && (
                <View style={[styles.capturedWrap, { backgroundColor: captured.draft.confidence === 'low' || captured.draft.amount === null ? colors.redBg : colors.greenBg }]}>
                  <View style={styles.captured}>
                    <Sparkles size={18} color={captured.draft.confidence === 'low' || captured.draft.amount === null ? colors.red : colors.green} />
                    <View style={styles.capturedText}>
                      <Text accessibilityLiveRegion="polite" style={[styles.capturedTitle, { color: colors.textPrimary }]}>
                        {captured.draft.amount === null
                          ? 'Nominal belum terbaca. Isi nominalnya, lalu periksa kolom lain.'
                          : captured.draft.confidence === 'low'
                            ? `Terisi dari ${captured.kind === 'receipt' ? 'nota' : 'suara'}, tetapi kurang yakin. Periksa nominal dan kategori.`
                            : `Terisi otomatis dari ${captured.kind === 'receipt' ? 'nota' : 'suara'}. Periksa lalu simpan.`}
                      </Text>
                      {!!captured.draft.transcript && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>“{captured.draft.transcript}”</Text>}
                      {!!captured.draft.merchant && captured.kind === 'receipt' && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{captured.draft.merchant}</Text>}
                    </View>
                    {!locked && (
                      <View style={styles.capturedActions}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={captured.kind === 'receipt' ? 'Foto nota lagi' : 'Rekam ulang'}
                          onPress={() => {
                            tapLight();
                            setCaptured(null);
                            setManualOverride(false);
                            setRedoKey((k) => k + 1);
                          }}
                          hitSlop={4}
                          style={[styles.redo, { backgroundColor: colors.bgCard }]}
                        >
                          <RotateCcw size={16} color={colors.textPrimary} />
                        </Pressable>
                      </View>
                    )}
                  </View>
                  {captured.kind === 'voice' && !!captured.meta?.audioUri && (
                    <VoiceAudioPreview
                      uri={captured.meta.audioUri}
                      durationMs={captured.meta.audioDurationMs}
                      waveform={captured.meta.waveform}
                    />
                  )}
                  {captured.kind === 'receipt' && confirmedReceipt && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('receipt_viewPhoto')}
                      onPress={() => { tapLight(); setLightboxOpen(true); }}
                      style={[styles.receiptCompareBtn, { backgroundColor: colors.bgCard, borderColor: colors.border }]}
                    >
                      <View style={styles.receiptThumbBox}>
                        <Image
                          source={{ uri: confirmedReceipt.uri }}
                          resizeMode="cover"
                          style={[
                            styles.receiptThumbImg,
                            confirmedReceipt.rotation ? { transform: [{ rotate: `${confirmedReceipt.rotation}deg` }] } : null,
                          ]}
                        />
                      </View>
                      <View style={styles.capturedText}>
                        <Text style={[styles.receiptCompareTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                          {t('receipt_viewPhoto')}
                        </Text>
                        <Text numberOfLines={1} style={[financeStyles.muted, { color: colors.textSecondary }]}>
                          {t('receipt_zoomHint')}
                        </Text>
                      </View>
                      <View style={[styles.zoomIconCircle, { backgroundColor: colors.accentSoft }]}>
                        <Maximize2 size={15} color={colors.accent} />
                      </View>
                    </Pressable>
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
                        onPress={() => { if (!selected) { tapLight(); update({ type: kind, category: '' }); } }}
                        style={[styles.segmentItem, selected && { backgroundColor: kind === 'expense' ? colors.red : colors.green }]}
                      >
                        <Text style={[styles.segmentText, { color: selected ? (colors.dark ? '#170A12' : '#FFFFFF') : colors.textSecondary }]}>{kind === 'expense' ? t('tx_expense') : t('tx_income')}</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={styles.amountHeaderRow}>
                  <Text style={[styles.amountLabel, { color: colors.textSecondary }]}>{t('tx_amount')}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('tx_calcToggle')}
                    accessibilityState={{ expanded: calcOpen }}
                    disabled={locked}
                    hitSlop={8}
                    onPress={() => {
                      tapLight();
                      setCalcOpen((v) => {
                        if (!v) setCalcExpr(draft.amount);
                        return !v;
                      });
                    }}
                    style={[styles.calcToggle, { backgroundColor: calcOpen ? colors.accentSoft : colors.bgInput, borderColor: calcOpen ? colors.accent : colors.border }]}
                  >
                    <Calculator size={14} color={calcOpen ? colors.accent : colors.textSecondary} />
                    <Text style={[styles.calcToggleText, { color: calcOpen ? colors.accent : colors.textSecondary, fontFamily: colors.fontBold }]}>{t('tx_calcToggle')}</Text>
                  </Pressable>
                </View>
                {calcOpen ? (
                  <View style={styles.calcWrap}>
                    <TextInput
                      accessibilityLabel={t('tx_calcToggle')}
                      value={calcExpr}
                      onChangeText={(raw) => { setCalcExpr(raw); setError(''); }}
                      placeholder="25.000 + 18.500"
                      placeholderTextColor={colors.textMuted}
                      onSubmitEditing={applyCalculator}
                      editable={!locked}
                      style={[styles.calcInput, { color: colors.textPrimary, backgroundColor: colors.bgInput, borderColor: colors.accent }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
                    />
                    <View style={styles.quickAmtRow}>
                      {([' + ', ' - ', ' × ', ' ÷ '] as const).map((op) => (
                        <Pressable
                          key={op}
                          accessibilityRole="button"
                          onPress={() => { tapLight(); setCalcExpr((prev) => `${prev}${op}`); }}
                          style={[styles.calcKey, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
                        >
                          <Text style={[styles.calcKeyText, { color: colors.accent, fontFamily: colors.fontBold }]}>{op.trim()}</Text>
                        </Pressable>
                      ))}
                      {([2, 3] as const).map((div) => (
                        <Pressable
                          key={div}
                          accessibilityRole="button"
                          accessibilityLabel={`${t('tx_splitPerPerson')} ÷${div}`}
                          onPress={() => {
                            const per = splitAmount(calcExpr || draft.amount, div);
                            if (per) {
                              tapLight();
                              update({ amount: per });
                              setCalcExpr(per);
                              setCalcOpen(false);
                            } else {
                              setError(t('tx_calcInvalid'));
                            }
                          }}
                          style={[styles.calcKey, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
                        >
                          <Text style={[styles.calcKeyText, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>÷{div}</Text>
                        </Pressable>
                      ))}
                      <Pressable
                        accessibilityRole="button"
                        onPress={applyCalculator}
                        style={[styles.calcKey, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                      >
                        <Text style={[styles.calcKeyText, { color: colors.onAccent, fontFamily: colors.fontBold }]}>=</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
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
                )}
                <View style={styles.quickAmtRow}>
                  {([
                    ['+10rb', () => { tapLight(); update({ amount: addQuickRupiah(draft.amount, 10_000) }); }],
                    ['+25rb', () => { tapLight(); update({ amount: addQuickRupiah(draft.amount, 25_000) }); }],
                    ['+50rb', () => { tapLight(); update({ amount: addQuickRupiah(draft.amount, 50_000) }); }],
                    ['+100rb', () => { tapLight(); update({ amount: addQuickRupiah(draft.amount, 100_000) }); }],
                    ['000', () => { tapLight(); update({ amount: appendThousands(draft.amount) }); }],
                  ] as const).map(([chipLabel, onTap]) => (
                    <Pressable
                      key={chipLabel}
                      accessibilityRole="button"
                      disabled={locked}
                      hitSlop={4}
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
                <Text style={label}>{t('tx_category')}</Text>
                {topCategories.length > 0 && (
                  <View style={styles.freqWrap}>
                    <Text style={[styles.freqLabel, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>{t('tx_frequent')}</Text>
                    <View style={financeStyles.choices}>
                      {topCategories.map((catName) => (
                        <Choice
                          key={catName}
                          label={catName}
                          selected={draft.category === catName}
                          disabled={locked}
                          onPress={() => { tapLight(); update({ category: catName }); }}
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
                        onPress={() => { tapLight(); update({ category: name }); }}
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
      <ReceiptLightboxModal
        visible={lightboxOpen}
        receipt={confirmedReceipt}
        summary={{
          merchant: captured?.draft.merchant || draft.notes || null,
          amountText: draft.amount ? `${draft.type === 'income' ? '+' : '−'}Rp${draft.amount}` : null,
          date: draft.date || null,
        }}
        onRotate={confirmedReceipt ? () => setReceiptRotation(nextRotationDeg(confirmedReceipt.rotation ?? 0)) : undefined}
        onClose={() => setLightboxOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { paddingBottom: 24 },
  capturedWrap: { padding: 12, borderRadius: radius.control + 2, gap: 10 },
  captured: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  capturedText: { flex: 1, gap: 3 },
  capturedTitle: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 19 },
  capturedActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  redo: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  receiptCompareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: radius.control,
    borderWidth: 1,
    minHeight: 60,
  },
  receiptThumbBox: {
    width: 44,
    height: 54,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#0B0B14',
  },
  receiptThumbImg: { width: '100%', height: '100%' },
  receiptCompareTitle: { fontSize: 13 },
  zoomIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBox: { gap: 6, padding: 13 },
  segment: { flexDirection: 'row', borderRadius: radius.chip, padding: 3 },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: fonts.bold, fontSize: 13.5 },
  amountHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  amountLabel: { fontFamily: fonts.medium, fontSize: 12 },
  calcToggle: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.chip, borderWidth: 1, minHeight: 34 },
  calcToggleText: { fontSize: 11.5 },
  calcWrap: { gap: 8 },
  calcInput: { borderWidth: 1.5, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.bold, fontSize: 20, fontVariant: ['tabular-nums'] },
  calcKey: { minWidth: 42, minHeight: 38, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  calcKeyText: { fontSize: 15 },
  multiCard: { gap: 10 },
  multiHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multiRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.control, borderWidth: 1 },
  multiCheck: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  amountPrefix: { fontFamily: fonts.bold, fontSize: 19 },
  amountInput: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.6, paddingVertical: 2, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  catGap: { marginRight: '2%' },
  cat: { width: '23.5%', minHeight: 72, borderRadius: radius.control, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 3, paddingVertical: 7 },
  catText: { fontFamily: fonts.semibold, fontSize: 11, textAlign: 'center', lineHeight: 13 },
  quickAmtRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  quickAmtChip: { paddingHorizontal: 11, paddingVertical: 8, minHeight: 36, borderRadius: radius.chip, borderWidth: 1, justifyContent: 'center' },
  quickAmtText: { fontSize: 12 },
  freqWrap: { gap: 4, marginBottom: 2 },
  freqLabel: { fontSize: 11.5 },
  stickyFooter: { borderTopWidth: 1, paddingHorizontal: 14, paddingTop: 8 },
  stickyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stickySummary: { flex: 1, minWidth: 0, gap: 1 },
  stickyAmount: { fontSize: 14.5, fontVariant: ['tabular-nums'] },
  stickyMeta: { fontSize: 11 },
  trashBtn: { width: 44, height: 44, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
