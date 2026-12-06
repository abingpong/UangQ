import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { Archive, ArchiveRestore, Banknote, Building2, Smartphone, Wallet as WalletIcon } from 'lucide-react-native';
import { GradientCard, Nominal } from '../components/Money';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import ProviderPicker from '../components/ProviderPicker';
import { resolveProvider } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { walletColor, useTheme } from '../context/ThemeContext';
import { WalletRow } from '../components/WalletNote';
import { createWallet, fetchWallets, getCachedWallets, setWalletArchived } from '../lib/financeData';
import type { Wallet, WalletKind } from '../lib/financeData';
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
  const { colors, formatCurrency, formatNumber } = useTheme();
  const userId = user?.id;
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [loading, setLoading] = useState(() => !(getCachedWallets(userId)?.length));
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const forceRef = useRef(false);
  const hasWalletsRef = useRef(wallets.length > 0);
  hasWalletsRef.current = wallets.length > 0;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletKind>('bank');
  const [provider, setProvider] = useState('');
  const [balance, setBalance] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retryWallet, setRetryWallet] = useState<WalletRequest | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Wallet | null>(null);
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
      await createWallet(userId, request);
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

  const active = useMemo(() => wallets.filter((wallet) => !wallet.archived_at), [wallets]);
  const archived = useMemo(() => wallets.filter((wallet) => wallet.archived_at), [wallets]);
  const summary = useMemo(() => summarizeWallets(wallets), [wallets]);
  const walletIndexById = useMemo(() => new Map(wallets.map((item, idx) => [item.id, idx])), [wallets]);
  const summaryItemById = useMemo(() => new Map(summary.items.map((item) => [item.wallet.id, item])), [summary]);
  const locked = saving || !!retryWallet;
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
        amount={formatCurrency(Number(wallet.current_balance))}
        subAmount={subAmount}
        color={walletColor(index)}
        trailing={(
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
        )}
      />
    );
  }

  const total = active.reduce((sum, wallet) => sum + Number(wallet.current_balance), 0);

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgPrimary }]}>
      <ScreenHeader title="Dompet" onBack={() => navigation.goBack()} action={<ActionButton label={adding ? 'Tutup' : 'Tambah'} onPress={() => { setError(''); setAdding(!adding); }} disabled={locked} />} />
      <ScrollView contentContainerStyle={financeStyles.content} keyboardShouldPersistTaps="handled">
        {!!loadError && <InlineNotice message={loadError} onRetry={refresh} />}
        {adding && (
          <View style={[styles.form, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            <Text accessibilityRole="header" style={[styles.name, { color: colors.textPrimary }]}>Dompet baru</Text>
            <View style={financeStyles.choices}>
              {walletOptions.map((option) => <Choice key={option.type} label={option.label} selected={type === option.type} disabled={locked} onPress={() => {
                if (type !== option.type) { setType(option.type); setProvider(''); setName(option.type === 'cash' ? 'Tunai' : ''); }
              }} />)}
            </View>
            {(type === 'bank' || type === 'ewallet') && (
              <ProviderPicker
                kind={type}
                selectedCode={provider}
                disabled={locked}
                onSelect={(option) => {
                  setProvider(option ? option.code : '');
                  if (option) setName(option.name);
                }}
              />
            )}
            <View style={financeStyles.field}>
              <Text style={label}>Nama dompet</Text>
              <TextInput accessibilityLabel="Nama dompet" value={name} onChangeText={setName} maxLength={80} style={input} editable={!locked} />
            </View>
            <View style={financeStyles.field}>
              <Text style={label}>Saldo awal (Rp)</Text>
              <TextInput accessibilityLabel="Saldo awal dalam Rupiah" value={balance} onChangeText={setBalance} maxLength={26} keyboardType="numeric" style={input} editable={!locked} />
            </View>
            {!!error && <InlineNotice message={error} />}
            <ActionButton label={saving ? 'Menyimpan…' : retryWallet ? 'Coba simpan ulang' : 'Simpan dompet'} onPress={addWallet} disabled={saving} />
          </View>
        )}
        {!adding && !!error && <InlineNotice message={error} />}
        {loading && <ActivityIndicator accessibilityLabel="Memuat dompet" color={colors.accent} />}
        {!loading && !loadError && !active.length && !adding && (
          <View style={styles.empty}>
            <Text style={{ color: colors.textSecondary }}>Belum ada dompet aktif. Buat satu untuk mulai mencatat.</Text>
            <ActionButton label="Buat dompet" onPress={() => setAdding(true)} />
          </View>
        )}
        {!!active.length && (
          <GradientCard>
            <Text style={[styles.totalLabel, { color: colors.noteSoft }]}>Saldo {active.length} dompet aktif</Text>
            <Nominal value={formatNumber(Math.abs(total))} sign={total < 0 ? '−' : undefined} color={colors.noteInk} max={32} />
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
        )}
        {!!active.length && <Card padded={false} style={styles.list}>{summary.items.map((item, pos) => renderWallet(item.wallet, pos))}</Card>}
        {!!archived.length && (
          <>
            <View style={styles.archiveHeading}>
              <Archive color={colors.textSecondary} size={18} />
              <Text accessibilityRole="header" style={[styles.name, { color: colors.textPrimary }]}>Arsip</Text>
            </View>
            <Card padded={false} style={styles.list}>{archived.map(renderWallet)}</Card>
          </>
        )}
      </ScrollView>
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
  form: { padding: 16, borderWidth: 1, borderRadius: 20, gap: 14 },
  list: { overflow: 'hidden' },
  rowAction: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  totalLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  name: { fontSize: 16, fontFamily: fonts.bold },
  walletDetails: { flex: 1, minWidth: 0, gap: 3 },
  empty: { gap: 12, alignItems: 'flex-start' },
  archiveHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  distWrap: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)', gap: 2, marginTop: 12, padding: 1 },
  distSeg: { height: '100%', minWidth: 6, borderRadius: 3 },
});
