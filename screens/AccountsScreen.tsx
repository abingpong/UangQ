import { useCallback, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { Archive, ArchiveRestore, ArrowLeftRight, Banknote, Building2, ChevronRight, Pencil, SlidersHorizontal, Smartphone, Wallet as WalletIcon } from 'lucide-react-native';
import { GradientCard, Nominal } from '../components/Money';
import { Entrance } from '../components/RevealMotion';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles, surfaceWebStyle } from '../components/FinanceUI';
import ProviderPicker from '../components/ProviderPicker';
import { ListSkeleton } from '../components/Skeleton';
import { resolveProvider } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrivacy } from '../context/PrivacyContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { WalletRow } from '../components/WalletNote';
import { createWallet, fetchWallets, getCachedWallets, saveTransaction, setWalletArchived, updateWallet } from '../lib/financeData';
import type { Wallet, WalletKind } from '../lib/financeData';
import { notifySuccess, tapLight } from '../lib/haptics';
import { RECONCILE_CATEGORY, reconcileAdjustment } from '../lib/reconcile';
import { summarizeWallets } from '../lib/walletSummary';
import { parseInitialBalance } from '../lib/transactionInput';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';
import { fonts } from '../constants/type';

type Props = NativeStackScreenProps<HomeStackParamList, 'Accounts'>;

const walletOptions = [
  { type: 'bank', label: 'Bank', Icon: Building2 },
  { type: 'ewallet', label: 'E-wallet', Icon: Smartphone },
  { type: 'cash', label: 'Tunai', Icon: Banknote },
  { type: 'investment', label: 'Investasi', Icon: WalletIcon },
] as const;

interface WalletRequest {
  id: string;
  name: string;
  type: WalletKind;
  providerCode: string | null;
  balance: number;
}

export default function AccountsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const { showAmounts, hiddenMask } = usePrivacy();
  const { showToast } = useToast();
  const userId = user?.id;
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [loading, setLoading] = useState(() => !(getCachedWallets(userId)?.length));
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const forceRef = useRef(false);
  const hasWalletsRef = useRef(wallets.length > 0);
  hasWalletsRef.current = wallets.length > 0;
  const [adding, setAdding] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletKind>('bank');
  const [provider, setProvider] = useState('');
  const [balance, setBalance] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retryWallet, setRetryWallet] = useState<WalletRequest | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Wallet | null>(null);
  const [reconcileTarget, setReconcileTarget] = useState<Wallet | null>(null);
  const [actualBalance, setActualBalance] = useState('');
  const [reconciling, setReconciling] = useState(false);
  const operation = useRef(false);

  useFocusEffect(useCallback(() => {
    if (!userId) return;
    const controller = new AbortController();
    const force = forceRef.current;
    forceRef.current = false;
    if (!hasWalletsRef.current || force) setLoading(true);
    setLoadError('');
    fetchWallets(userId, controller.signal, { force }).then((data) => {
      if (!controller.signal.aborted) setWallets(data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError('Dompet gagal dimuat. Periksa koneksi lalu coba lagi.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [userId, reload]));

  function refresh() {
    forceRef.current = true;
    setReload((version) => version + 1);
  }

  async function addWallet() {
    if (!userId || operation.current) return;
    let request = retryWallet;
    if (!request) {
      const startingBalance = parseInitialBalance(balance);
      if (!name.trim()) return setError('Masukkan nama dompet.');
      if (startingBalance === null) return setError('Masukkan saldo awal dalam Rupiah bulat, misalnya 100.000 atau 0.');
      try {
        request = { id: randomUUID(), name: name.trim(), type, providerCode: provider || null, balance: startingBalance };
      } catch {
        return setError('Penyimpanan memerlukan koneksi HTTPS atau aplikasi UangQ.');
      }
    }
    operation.current = true;
    setSaving(true);
    setError('');
    try {
      await createWallet(userId, request!);
      notifySuccess();
      setRetryWallet(null);
      setName('');
      setProvider('');
      setBalance('0');
      setAdding(false);
      refresh();
    } catch (reason) {
      if ((reason as { code?: string })?.code === 'permission-denied') {
        setRetryWallet(null);
        setError('Dompet gagal disimpan. Periksa kembali isian Anda.');
      } else {
        // Same id on retry, so the wallet is never created twice.
        setRetryWallet(request);
        setError('Koneksi terputus. Coba simpan ulang.');
      }
    } finally {
      operation.current = false;
      setSaving(false);
    }
  }

  async function archiveWallet() {
    if (!archiveTarget || !userId || operation.current) return;
    operation.current = true;
    setSaving(true);
    setError('');
    try {
      const archivedAt = archiveTarget.archived_at ? null : new Date().toISOString();
      await setWalletArchived(userId, archiveTarget.id, !archiveTarget.archived_at);
      setWallets((previous) => previous.map((wallet) => wallet.id === archiveTarget.id ? { ...wallet, archived_at: archivedAt } : wallet));
      refresh();
    } catch {
      setError('Status dompet tidak dapat diperbarui. Coba lagi.');
    } finally {
      setArchiveTarget(null);
      operation.current = false;
      setSaving(false);
    }
  }

  async function saveWalletForm() {
    if (!userId || operation.current) return;
    if (!name.trim()) return setError('Masukkan nama dompet.');
    if (editingWallet) {
      operation.current = true;
      setSaving(true);
      setError('');
      try {
        await updateWallet(userId, editingWallet.id, {
          name: name.trim(),
          type,
          providerCode: type === 'bank' || type === 'ewallet' ? (provider || null) : null,
        });
        notifySuccess();
        showToast(t('wallet_saved'));
        setEditingWallet(null);
        setName('');
        setProvider('');
        setAdding(false);
        refresh();
      } catch {
        setError('Dompet gagal disimpan. Periksa koneksi lalu coba lagi.');
      } finally {
        operation.current = false;
        setSaving(false);
      }
      return;
    }
    await addWallet();
  }

  function startEditWallet(wallet: Wallet) {
    tapLight();
    setError('');
    setReconcileTarget(null);
    setEditingWallet(wallet);
    setName(wallet.name);
    setType((['bank', 'ewallet', 'cash', 'investment'].includes(wallet.type) ? wallet.type : 'bank') as WalletKind);
    setProvider(wallet.provider_code ?? '');
    setAdding(true);
  }

  function startReconcile(wallet: Wallet) {
    setError('');
    setReconcileTarget(wallet);
    setActualBalance(String(Math.round(Number(wallet.current_balance))));
  }

  async function applyReconcile() {
    if (!reconcileTarget || !userId || operation.current) return;
    const actual = parseInitialBalance(actualBalance);
    if (actual === null) return setError(t('wallet_reconcileInvalid'));
    const recorded = Math.round(Number(reconcileTarget.current_balance));
    const adj = reconcileAdjustment(recorded, actual);
    if (!adj) {
      showToast(t('wallet_reconcileSame'), 'info');
      setReconcileTarget(null);
      return;
    }
    let id: string;
    try {
      id = randomUUID();
    } catch {
      return setError(t('wallet_reconcileError'));
    }
    operation.current = true;
    setReconciling(true);
    setError('');
    try {
      await saveTransaction(userId, {
        id,
        isNew: true,
        accountId: reconcileTarget.id,
        category: RECONCILE_CATEGORY,
        type: adj.type,
        amount: adj.amount,
        notes: t('wallet_reconcileNote'),
        date: new Date(),
      });
      showToast(
        t('wallet_reconcileDone', {
          name: reconcileTarget.name,
          sign: adj.type === 'income' ? '+' : '−',
          amount: formatNumber(adj.amount),
        }),
      );
      setReconcileTarget(null);
      refresh();
    } catch {
      setError(t('wallet_reconcileError'));
    } finally {
      operation.current = false;
      setReconciling(false);
    }
  }

  const active = useMemo(() => wallets.filter((wallet) => !wallet.archived_at), [wallets]);
  const archived = useMemo(() => wallets.filter((wallet) => wallet.archived_at), [wallets]);
  const summary = useMemo(() => summarizeWallets(wallets), [wallets]);
  const walletIndexById = useMemo(() => new Map(wallets.map((item, idx) => [item.id, idx])), [wallets]);
  const summaryItemById = useMemo(() => new Map(summary.items.map((item) => [item.wallet.id, item])), [summary]);
  const locked = saving || reconciling || !!retryWallet;
  usePreventRemove(adding && locked, () => setError('Selesaikan penyimpanan sebelum menutup formulir dompet.'));
  const label = [financeStyles.label, { color: colors.textPrimary }];
  const input = [financeStyles.input, { color: colors.textPrimary, backgroundColor: colors.bgInput, borderColor: colors.border }];

  function renderWallet(wallet: Wallet, position: number) {
    const selectedType = walletOptions.find((option) => option.type === wallet.type);
    const index = walletIndexById.get(wallet.id) ?? 0;
    const providerInfo = resolveProvider(wallet.provider_code, wallet.name);
    const baseKind = selectedType?.label ?? wallet.type;
    const kindLabel = providerInfo?.region === 'intl' && providerInfo.country && providerInfo.country !== 'Global'
      ? `${baseKind} · ${providerInfo.country}`
      : baseKind;
    const loc = summaryItemById.get(wallet.id);
    const subAmount = !wallet.archived_at && loc
      ? (loc.balance < 0 ? 'Negatif' : summary.positiveTotal > 0 ? `${loc.share}%` : undefined)
      : undefined;
    return (
      <WalletRow
        key={wallet.id}
        first={position === 0}
        muted={!!wallet.archived_at}
        name={wallet.name}
        kind={kindLabel}
        type={wallet.type}
        providerCode={wallet.provider_code}
        amount={showAmounts ? `${Number(wallet.current_balance) < 0 ? '−' : ''}Rp${formatNumber(Math.abs(Number(wallet.current_balance)))}` : `Rp${hiddenMask}`}
        subAmount={subAmount}
        color={walletColor(index)}
        trailing={(
          <View style={styles.trailingActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${t('wallet_edit')} ${wallet.name}`}
              disabled={locked}
              onPress={() => startEditWallet(wallet)}
              hitSlop={6}
              style={({ pressed }) => [styles.rowAction, { backgroundColor: pressed ? colors.accentSoft : colors.bgInput }]}
            >
              <Pencil size={15} color={colors.accent} />
            </Pressable>
            {!wallet.archived_at && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('wallet_reconcile')} ${wallet.name}`}
                disabled={locked}
                onPress={() => startReconcile(wallet)}
                hitSlop={6}
                style={({ pressed }) => [styles.rowAction, { backgroundColor: pressed ? colors.accentSoft : colors.bgInput }]}
              >
                <SlidersHorizontal size={16} color={colors.accent} />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${wallet.archived_at ? 'Aktifkan lagi' : 'Arsipkan'} ${wallet.name}`}
              disabled={locked}
              onPress={() => setArchiveTarget(wallet)}
              hitSlop={6}
              style={({ pressed }) => [styles.rowAction, { backgroundColor: pressed ? colors.accentSoft : colors.bgInput }]}
            >
              {wallet.archived_at ? <ArchiveRestore size={17} color={colors.accent} /> : <Archive size={17} color={colors.textSecondary} />}
            </Pressable>
          </View>
        )}
      />
    );
  }

  const total = active.reduce((sum, wallet) => sum + Number(wallet.current_balance), 0);

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader
        title={t('wallets_title')}
        onBack={() => navigation.goBack()}
        action={(
          <ActionButton
            size="sm"
            label={adding ? t('common_close') : t('common_add')}
            onPress={() => {
              setError('');
              if (adding) {
                setAdding(false);
                setEditingWallet(null);
                setName('');
                setProvider('');
              } else {
                setEditingWallet(null);
                setName('');
                setProvider('');
                setBalance('0');
                setAdding(true);
              }
            }}
            disabled={locked}
          />
        )}
      />
      <KeyboardAvoidingView style={financeStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
      <ScrollView
        contentContainerStyle={financeStyles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && wallets.length > 0} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {!!loadError && <InlineNotice message={loadError} onRetry={refresh} />}
        {adding && (
          <View style={[styles.form, { backgroundColor: colors.bgCard, borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border, borderWidth: Math.max(1, colors.surfaceBorderWidth), borderStyle: colors.surfaceBorderStyle, borderRadius: colors.cardRadius }, surfaceWebStyle(colors)]}>
            <Text accessibilityRole="header" style={[styles.name, { color: colors.textPrimary }]}>{editingWallet ? t('wallet_editTitle') : 'Dompet baru'}</Text>
            <View style={financeStyles.choices}>
              {walletOptions.map((option) => <Choice key={option.type} label={option.label} selected={type === option.type} disabled={locked} onPress={() => {
                if (type !== option.type) { setType(option.type); setProvider(''); if (!editingWallet) setName(option.type === 'cash' ? 'Tunai' : ''); }
              }} />)}
            </View>
            {(type === 'bank' || type === 'ewallet') && (
              <ProviderPicker
                kind={type}
                selectedCode={provider}
                disabled={locked}
                onSelect={(option) => {
                  setProvider(option ? option.code : '');
                  if (option && !editingWallet) setName(option.name);
                }}
              />
            )}
            <View style={financeStyles.field}>
              <Text style={label}>Nama dompet</Text>
              <TextInput accessibilityLabel="Nama dompet" value={name} onChangeText={setName} maxLength={80} style={input} editable={!locked} />
            </View>
            {!editingWallet && (
              <View style={financeStyles.field}>
                <Text style={label}>Saldo awal (Rp)</Text>
                <TextInput accessibilityLabel="Saldo awal dalam Rupiah" value={balance} onChangeText={setBalance} maxLength={26} keyboardType="numeric" style={input} editable={!locked} />
              </View>
            )}
            {!!error && <InlineNotice message={error} />}
            <ActionButton label={saving ? t('common_saving') : retryWallet ? 'Coba simpan ulang' : t('common_save')} onPress={() => void saveWalletForm()} disabled={saving} />
          </View>
        )}
        {!adding && !!error && <InlineNotice message={error} />}
        {reconcileTarget && (
          <View style={[styles.form, { backgroundColor: colors.bgCard, borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border, borderWidth: Math.max(1, colors.surfaceBorderWidth), borderStyle: colors.surfaceBorderStyle, borderRadius: colors.cardRadius }, surfaceWebStyle(colors)]}>
            <Text accessibilityRole="header" style={[styles.name, { color: colors.textPrimary }]}>
              {`${t('wallet_reconcile')} · ${reconcileTarget.name}`}
            </Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
              {t('wallet_reconcileHint', { name: reconcileTarget.name })}
            </Text>
            <View style={financeStyles.field}>
              <Text style={label}>{t('wallet_reconcileActual')}</Text>
              <TextInput
                accessibilityLabel={t('wallet_reconcileActual')}
                value={actualBalance}
                onChangeText={(value) => { setActualBalance(value); setError(''); }}
                maxLength={26}
                keyboardType="numeric"
                style={input}
                editable={!reconciling}
              />
            </View>
            <View style={styles.reconcileActions}>
              <ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={() => { setReconcileTarget(null); setError(''); }} disabled={reconciling} />
              <ActionButton size="sm" label={reconciling ? t('common_saving') : t('wallet_reconcileApply')} onPress={applyReconcile} disabled={reconciling} />
            </View>
          </View>
        )}
        {loading && !wallets.length && <ListSkeleton rows={4} />}
        {!loading && !loadError && !active.length && !adding && (
          <View style={styles.empty}>
            <Text style={{ color: colors.textSecondary }}>Belum ada dompet aktif. Buat satu untuk mulai mencatat.</Text>
            <ActionButton label="Buat dompet" onPress={() => setAdding(true)} />
          </View>
        )}
        {!!active.length && (
          <Entrance delay={40} distance={16} scaleFrom={0.97} duration={420} playKey={userId}>
            <GradientCard waveKey={`${userId ?? 'anon'}-${reload}`}>
              <Text style={[styles.totalLabel, { color: colors.noteSoft }]}>Saldo {active.length} dompet aktif</Text>
              <Nominal
                value={showAmounts ? formatNumber(Math.abs(total)) : hiddenMask}
                sign={total < 0 ? '−' : undefined}
                color={colors.noteInk}
                max={32}
                highlight
                scramble={showAmounts}
                scrambleKey={`${userId ?? 'anon'}-${reload}-${total}`}
                scrambleDelay={120}
                scrambleDuration={780}
              />
              {summary.segments.length > 1 && (
                <View style={styles.distWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  {summary.segments.map((seg) => (
                    <View
                      key={seg.wallet.id}
                      style={[styles.distSeg, { flex: seg.balance, backgroundColor: walletColor(seg.colorIndex) }]}
                    />
                  ))}
                </View>
              )}
            </GradientCard>
          </Entrance>
        )}
        {active.length >= 2 && (
          <Entrance delay={90} distance={14} duration={380} playKey={userId}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('account_transferTitle')}
              onPress={() => navigation.navigate('Transfer')}
              style={({ pressed }) => [styles.transferCard, { backgroundColor: pressed ? colors.bgInput : colors.bgCard, borderRadius: colors.cardRadius, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]}
            >
              <View style={[styles.transferIcon, { backgroundColor: colors.accentSoft }]}><ArrowLeftRight size={20} color={colors.accent} /></View>
              <View style={styles.walletDetails}>
                <Text style={[styles.name, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{t('account_transferTitle')}</Text>
                <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>{t('account_transferDesc')}</Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </Pressable>
          </Entrance>
        )}
        {!!active.length && (
          <Entrance delay={130} distance={16} duration={400} playKey={userId}>
            <Card padded={false} style={styles.list}>{summary.items.map((item, pos) => renderWallet(item.wallet, pos))}</Card>
          </Entrance>
        )}
        {!!archived.length && (
          <Entrance delay={200} distance={14} duration={380} playKey={userId}>
            <View style={styles.archiveHeading}>
              <Archive color={colors.textSecondary} size={18} />
              <Text accessibilityRole="header" style={[styles.name, { color: colors.textPrimary }]}>Arsip</Text>
            </View>
            <Card padded={false} style={styles.list}>{archived.map(renderWallet)}</Card>
          </Entrance>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
      {archiveTarget && (
        <ConfirmDialog
          title={archiveTarget.archived_at ? 'Aktifkan dompet?' : 'Arsipkan dompet?'}
          message={archiveTarget.archived_at ? 'Dompet akan muncul kembali di Beranda dan bisa dipilih untuk transaksi baru.' : 'Riwayat transaksi tetap tersedia di laporan. Dompet arsip dikeluarkan dari saldo aktif.'}
          action={archiveTarget.archived_at ? 'Aktifkan dompet' : 'Arsipkan dompet'}
          busy={saving}
          onConfirm={archiveWallet}
          onCancel={() => setArchiveTarget(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { padding: 13, borderWidth: 1, borderRadius: 18, gap: 10 },
  list: { overflow: 'hidden' },
  transferCard: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, padding: 12 },
  transferIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowAction: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  trailingActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reconcileActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  totalLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  name: { fontSize: 15, fontFamily: fonts.bold },
  walletDetails: { flex: 1, minWidth: 0, gap: 3 },
  empty: { gap: 12, alignItems: 'flex-start' },
  archiveHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  distWrap: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)', gap: 2, marginTop: 12, padding: 1 },
  distSeg: { height: '100%', minWidth: 6, borderRadius: 3 },
});
