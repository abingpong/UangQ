import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { RotateCcw, Sparkles } from 'lucide-react-native';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProviderLogo } from '../components/ProviderLogo';
import QuickCapture from '../components/QuickCapture';
import type { CaptureMode } from '../components/QuickCapture';
import { pickWebReceiptImage } from '../lib/capture';
import type { ReceiptImage, TransactionDraft } from '../lib/capture';
import { fonts, radius } from '../constants/type';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, resolveProvider } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { StaleDataError, deleteTransaction, fetchTransaction, fetchWallets, getCachedWallets, saveTransaction } from '../lib/financeData';
import type { SaveRequest, Transaction, TransactionKind, Wallet } from '../lib/financeData';
import { localDateKey, parseRupiah, transactionTimestamp } from '../lib/transactionInput';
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
  const userId = user?.id;
  const transactionId = route.params?.transactionId;
  const captureMode = route.params?.capture;
  const initialReceipt = route.params?.receipt;
  const captureKey = route.params?.at ?? 0;
  const cachedWallets = getCachedWallets(userId);
  const [wallets, setWallets] = useState<Wallet[]>(() => cachedWallets ?? []);
  const [draft, setDraft] = useState<Draft>(() => ({
    type: 'expense',
    accountId: cachedWallets?.find((wallet) => !wallet.archived_at)?.id ?? '',
    category: '',
    amount: '',
    notes: '',
    date: localDateKey(new Date()),
  }));
  const [original, setOriginal] = useState<Transaction | null>(null);
  const [captured, setCaptured] = useState<{ kind: CaptureMode; draft: TransactionDraft } | null>(null);
  const [manualOverride, setManualOverride] = useState(false);
  const [redoKey, setRedoKey] = useState(0);
  const [redoReceipt, setRedoReceipt] = useState<ReceiptImage | undefined>(undefined);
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
  const categories = (draft.type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((category) => category.name);
  if (original?.categories?.type === draft.type && !categories.includes(original.categories.name)) categories.unshift(original.categories.name);
  const locked = !saved && (saving || !!retryRequest);
  const input = [financeStyles.input, { color: colors.textPrimary, backgroundColor: colors.bgInput, borderColor: colors.border }];
  const label = [financeStyles.label, { color: colors.textPrimary }];

  // A fresh capture request (another tap on the + fan) starts over cleanly.
  useEffect(() => {
    setCaptured(null);
    setManualOverride(false);
    setRedoReceipt(undefined);
    setRedoKey(0);
  }, [captureKey]);

  const dedicatedMode: CaptureMode | undefined = captureMode === 'voice'
    ? 'voice'
    : captureMode === 'receipt' || captureMode === 'library'
      ? 'receipt'
      : undefined;
  const isCaptureStage = !transactionId && !captured && !manualOverride && !!dedicatedMode;
  const headerTitle = transactionId
    ? 'Ubah transaksi'
    : isCaptureStage
      ? (dedicatedMode === 'voice' ? 'Rekam suara' : 'Foto nota')
      : captured
        ? 'Konfirmasi transaksi'
        : 'Catat transaksi';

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
    const names = (result.type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES).map((category) => category.name);
    setError('');
    setDraft((previous) => ({
      ...previous,
      type: result.type,
      amount: result.amount ? formatNumber(result.amount) : previous.amount,
      notes: result.note || previous.notes,
      category: result.category && names.includes(result.category) ? result.category : previous.type === result.type ? previous.category : '',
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
    inFlight.current = true;
    setDeleting(true);
    try {
      await deleteTransaction(userId!, transactionId);
      setConfirmDelete(false);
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
    <SafeAreaView style={[financeStyles.screen, { backgroundColor: colors.bgPrimary }]}>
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
        <ScrollView contentContainerStyle={[financeStyles.content, styles.form]} keyboardShouldPersistTaps="handled">
          {isCaptureStage ? (
            <QuickCapture
              key={`${captureKey}-${redoKey}`}
              focusedMode={dedicatedMode}
              autoStart={captureMode === 'manual' ? undefined : captureMode}
              initialReceipt={redoReceipt ?? initialReceipt}
              disabled={locked}
              categories={{ income: INCOME_CATEGORIES.map((item) => item.name), expense: EXPENSE_CATEGORIES.map((item) => item.name) }}
              onDraft={applyCapture}
              onCancel={() => navigation.goBack()}
              onSwitchManual={() => setManualOverride(true)}
            />
          ) : loading ? <ActivityIndicator accessibilityLabel="Memuat formulir" color={colors.accent} /> : loadError ? (
            <InlineNotice message={loadError} onRetry={() => setLoadVersion((version) => version + 1)} />
          ) : (
            <>
              {!transactionId && !captured && !manualOverride && captureMode !== 'manual' && (
                <QuickCapture
                  key={captureKey}
                  disabled={locked}
                  categories={{ income: INCOME_CATEGORIES.map((item) => item.name), expense: EXPENSE_CATEGORIES.map((item) => item.name) }}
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
                          ? `Terisi dari ${captured.kind === 'receipt' ? 'nota' : 'suara'}, tetapi kurang yakin. Periksa nominal dan kategori.`
                          : `Terisi dari ${captured.kind === 'receipt' ? 'nota' : 'suara'}. Periksa lalu simpan untuk konfirmasi.`}
                    </Text>
                    {!!captured.draft.transcript && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>“{captured.draft.transcript}”</Text>}
                    {!!captured.draft.merchant && captured.kind === 'receipt' && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{captured.draft.merchant}</Text>}
                  </View>
                  {!locked && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={captured.kind === 'receipt' ? 'Foto nota lagi' : 'Rekam ulang'}
                      onPress={async () => {
                        if (captured.kind === 'receipt' && Platform.OS === 'web') {
                          const next = await pickWebReceiptImage().catch(() => null);
                          if (!next) return;
                          setRedoReceipt(next);
                          setCaptured(null);
                          setManualOverride(false);
                          setRedoKey((k) => k + 1);
                          return;
                        }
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
                    onChangeText={(amount) => update({ amount })}
                    maxLength={26}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.amountInput, { color: colors.textPrimary }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
                    editable={!locked}
                  />
                </View>
              </Card>
              <View style={financeStyles.field}>
                <Text style={label}>Kategori</Text>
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
                        <CategoryIcon name={name} type={draft.type} size={40} />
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
              <View style={financeStyles.field}>
                <Text style={label}>Tanggal</Text>
                <TextInput accessibilityLabel="Tanggal transaksi, tahun-bulan-hari" autoCorrect={false} autoCapitalize="none" maxLength={10} value={draft.date} onChangeText={(date) => update({ date })} placeholder="YYYY-MM-DD" placeholderTextColor={colors.textMuted} style={[input, financeStyles.amount]} editable={!locked} />
                <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Tahun-bulan-hari</Text>
              </View>
              <View style={financeStyles.field}>
                <Text style={label}>Catatan (opsional)</Text>
                <TextInput accessibilityLabel="Catatan transaksi" multiline maxLength={300} value={draft.notes} onChangeText={(notes) => update({ notes })} placeholder="Makan siang" placeholderTextColor={colors.textMuted} style={input} editable={!locked} />
              </View>
              {!!error && <InlineNotice message={error} />}
              <ActionButton label={saving ? 'Menyimpan…' : retryRequest ? 'Coba simpan ulang' : 'Simpan transaksi'} onPress={save} disabled={saving || deleting || (!retryRequest && !eligibleWallets.length)} />
              {!!transactionId && <ActionButton label="Hapus transaksi" variant="danger" onPress={() => setConfirmDelete(true)} disabled={locked || deleting} />}
            </>
          )}
        </ScrollView>
        </KeyboardAvoidingView>
      </Animated.View>
      {confirmDelete && <ConfirmDialog title="Hapus transaksi?" message="Transaksi akan dihapus dan saldo dompet dihitung kembali." action="Hapus transaksi" busy={deleting} onConfirm={remove} onCancel={() => setConfirmDelete(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { paddingBottom: 40 },
  captured: { flexDirection: 'row', gap: 10, padding: 14, borderRadius: radius.control + 2, alignItems: 'flex-start' },
  capturedText: { flex: 1, gap: 4 },
  capturedTitle: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  redo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  amountBox: { gap: 10, padding: 18 },
  segment: { flexDirection: 'row', borderRadius: radius.chip, padding: 4 },
  segmentItem: { flex: 1, minHeight: 42, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: fonts.bold, fontSize: 14 },
  amountLabel: { fontFamily: fonts.medium, fontSize: 13, marginTop: 6 },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  amountPrefix: { fontFamily: fonts.bold, fontSize: 22 },
  amountInput: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 38, letterSpacing: -0.8, paddingVertical: 2, fontVariant: ['tabular-nums'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 8 },
  catGap: { marginRight: '2%' },
  cat: { width: '23.5%', minHeight: 92, borderRadius: radius.control + 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4, paddingVertical: 10 },
  catText: { fontFamily: fonts.semibold, fontSize: 11.5, textAlign: 'center', lineHeight: 14 },
});
