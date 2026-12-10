import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { ArrowDown, ArrowLeftRight, Trash2 } from 'lucide-react-native';
import { ActionButton, Card, ConfirmDialog, InlineNotice, ScreenHeader, SectionTitle, financeStyles } from '../components/FinanceUI';
import DatePickerField from '../components/DatePickerField';
import { MoneyField, TextField } from '../components/FormBits';
import { Entrance } from '../components/RevealMotion';
import { WalletChoices } from '../components/WalletChoices';
import { fonts, radius } from '../constants/type';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { StaleDataError, fetchWallets, getCachedWallets } from '../lib/financeData';
import type { Wallet } from '../lib/financeData';
import { parseOptionalFee, transferPreview, validateTransfer } from '../lib/moneyTools';
import { createTransfer, deleteTransfer, fetchTransfers } from '../lib/toolsData';
import type { Transfer } from '../lib/toolsData';
import { localDateKey, parseRupiah, transactionTimestamp } from '../lib/transactionInput';
import { addQuickRupiah, appendThousands } from '../lib/uxHelpers';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Transfer'>;
const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

export default function TransferScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const userId = user?.id;
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(() => !getCachedWallets(userId));
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(() => localDateKey(new Date()));
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingRequest, setPendingRequest] = useState<{ id: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Transfer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const busy = useRef(false);

  const active = wallets.filter((wallet) => !wallet.archived_at);

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    if (!userId) return;
    try {
      const [walletData, history] = await Promise.all([fetchWallets(userId, signal, { force }), fetchTransfers(userId, 15)]);
      if (signal?.aborted) return;
      setWallets(walletData);
      setTransfers(history);
    } catch {
      if (!signal?.aborted) setError('Data dompet belum bisa dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]));

  // Pick sensible defaults once wallets are known: the first two active wallets.
  useEffect(() => {
    if (!active.length) return;
    setFromId((current) => (active.some((wallet) => wallet.id === current) ? current : active[0].id));
    setToId((current) => (active.some((wallet) => wallet.id === current) ? current : (active[1] ?? active[0]).id));
  }, [active.map((wallet) => wallet.id).join('|')]);

  const from = active.find((wallet) => wallet.id === fromId);
  const to = active.find((wallet) => wallet.id === toId);
  const parsedAmount = parseRupiah(amount);
  const parsedFee = parseOptionalFee(fee);
  const preview = from && to && parsedAmount !== null && parsedFee !== null && from.id !== to.id
    ? transferPreview(Number(from.current_balance), Number(to.current_balance), parsedAmount, parsedFee)
    : null;

  function swap() {
    setFromId(toId);
    setToId(fromId);
    setPendingRequest(null);
  }

  async function submit() {
    if (!userId || busy.current) return;
    const problem = validateTransfer({ fromId, toId, amount: parsedAmount, fee: parsedFee });
    if (problem) return setError(problem);
    const when = transactionTimestamp(date, new Date());
    if (!when) return setError('Masukkan tanggal yang valid dalam format YYYY-MM-DD, paling lambat hari ini.');
    let id = pendingRequest?.id;
    if (!id) {
      try {
        id = randomUUID();
      } catch {
        return setError('Penyimpanan memerlukan koneksi HTTPS atau aplikasi UangQ.');
      }
    }
    busy.current = true;
    setSaving(true);
    setError('');
    setDone('');
    try {
      await createTransfer(userId, { id, fromId, toId, amount: parsedAmount!, fee: parsedFee!, notes: notes.trim() || null, date: new Date(when) });
      setPendingRequest(null);
      setAmount('');
      setFee('');
      setNotes('');
      setDone(`Transfer ${formatNumber(parsedAmount!)} dari ${from?.name} ke ${to?.name} tersimpan. Saldo kedua dompet sudah diperbarui.`);
      showToast(`Transfer Rp${formatNumber(parsedAmount!)} ke ${to?.name} berhasil.`);
      await load(undefined, true);
    } catch (reason) {
      const code = (reason as { code?: string })?.code;
      if (reason instanceof StaleDataError) {
        setPendingRequest(null);
        setError(`${reason.message} Pilih dompet lain lalu coba lagi.`);
        void load(undefined, true);
      } else if (code === 'permission-denied' || code === 'invalid-argument') {
        setPendingRequest(null);
        setError('Transfer ditolak server. Periksa nominal, tanggal, dan dompet, lalu coba lagi.');
      } else {
        // Offline or timed out: the same id is reused, so a retry records the transfer once.
        setPendingRequest({ id });
        setError('Koneksi terputus sebelum hasil diterima. Coba simpan ulang.');
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function remove() {
    if (!userId || !deleteTarget || busy.current) return;
    busy.current = true;
    setDeleting(true);
    try {
      await deleteTransfer(userId, deleteTarget.id);
      setDeleteTarget(null);
      setDone('Transfer dihapus dan saldo kedua dompet dikembalikan.');
      showToast('Transfer dihapus & saldo dikembalikan.', 'info');
      await load(undefined, true);
    } catch {
      setDeleteTarget(null);
      setError('Transfer gagal dihapus. Periksa koneksi lalu coba lagi.');
    } finally {
      busy.current = false;
      setDeleting(false);
    }
  }

  const label = [financeStyles.label, { color: colors.textPrimary }];
  const rp = (value: number) => `${value < 0 ? '−' : ''}Rp${formatNumber(Math.abs(value))}`;

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader title={t('transfer_title')} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={financeStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
      <ScrollView contentContainerStyle={financeStyles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        {loading && <ActivityIndicator accessibilityLabel="Memuat dompet" color={colors.accent} />}
        {!loading && active.length < 2 ? (
          <Card style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Butuh minimal dua dompet</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
              Tambahkan dompet lain (misalnya e-wallet atau tunai) agar Anda bisa memindahkan saldo di antaranya tanpa mengubah laporan pemasukan dan pengeluaran.
            </Text>
            <ActionButton label="Buka dompet" variant="secondary" onPress={() => navigation.navigate('Accounts')} />
          </Card>
        ) : null}
        {active.length >= 2 && (
          <Entrance distance={14} duration={360} playKey={userId}>
            <View style={styles.form}>
              <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
                Top up e-wallet, tarik tunai, atau pindah saldo. Uangnya hanya berpindah tempat, jadi tidak dihitung sebagai pemasukan maupun pengeluaran.
              </Text>
              <View style={financeStyles.field}>
                <Text style={label}>Dari dompet</Text>
                <WalletChoices wallets={active} allWallets={wallets} selectedId={fromId} disabled={saving} onSelect={(id) => { setFromId(id); if (id === toId) setToId(fromId); setPendingRequest(null); }} />
              </View>
              <View style={styles.swapRow}>
                <View style={[styles.line, { backgroundColor: colors.border }]} />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tukar dompet asal dan tujuan"
                  onPress={swap}
                  disabled={saving}
                  style={({ pressed }) => [styles.swap, { backgroundColor: pressed ? colors.accentSoft : colors.bgCard, borderColor: colors.border }]}
                >
                  <ArrowLeftRight size={18} color={colors.accent} />
                </Pressable>
                <View style={[styles.line, { backgroundColor: colors.border }]} />
              </View>
              <View style={financeStyles.field}>
                <Text style={label}>Ke dompet</Text>
                <WalletChoices wallets={active} allWallets={wallets} selectedId={toId} disabledId={fromId} disabled={saving} onSelect={(id) => { setToId(id); setPendingRequest(null); }} />
              </View>
              <MoneyField label="Nominal" value={amount} onChangeText={(value) => { setAmount(value); setError(''); setPendingRequest(null); }} large editable={!saving} />
              <View style={styles.quickRow}>
                {([
                  ['+50rb', () => { setAmount(addQuickRupiah(amount, 50_000)); setError(''); setPendingRequest(null); }],
                  ['+100rb', () => { setAmount(addQuickRupiah(amount, 100_000)); setError(''); setPendingRequest(null); }],
                  ['+500rb', () => { setAmount(addQuickRupiah(amount, 500_000)); setError(''); setPendingRequest(null); }],
                  ['000', () => { setAmount(appendThousands(amount)); setError(''); setPendingRequest(null); }],
                ] as const).map(([chipLabel, onTap]) => (
                  <Pressable key={chipLabel} accessibilityRole="button" disabled={saving} onPress={onTap} style={[styles.quickChip, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
                    <Text style={[styles.quickChipText, { color: colors.accent, fontFamily: colors.fontBold }]}>{chipLabel}</Text>
                  </Pressable>
                ))}
              </View>
              <MoneyField label="Biaya admin (opsional)" value={fee} onChangeText={(value) => { setFee(value); setError(''); setPendingRequest(null); }} placeholder="0" hint="Misalnya Rp2.500 untuk transfer antarbank. Biaya ini dihitung sebagai pengeluaran 'Biaya Admin'." editable={!saving} />
              <DatePickerField label="Tanggal" value={date} onChange={(value) => { setDate(value); setError(''); }} maxDate={localDateKey(new Date())} disabled={saving} />
              <TextField label="Catatan (opsional)" value={notes} onChangeText={setNotes} placeholder="Top up GoPay" maxLength={300} editable={!saving} />

              {preview && from && to && (
                <Card style={styles.preview}>
                  <Text style={[styles.previewTitle, { color: colors.textSecondary }]}>Saldo setelah transfer</Text>
                  <View style={styles.previewRow}>
                    <Text numberOfLines={1} style={[styles.previewName, { color: colors.textPrimary }]}>{from.name}</Text>
                    <Text style={[styles.previewVal, { color: preview.from < 0 ? colors.red : colors.textPrimary }]}>{rp(preview.from)}</Text>
                  </View>
                  <ArrowDown size={16} color={colors.textMuted} style={styles.previewArrow} />
                  <View style={styles.previewRow}>
                    <Text numberOfLines={1} style={[styles.previewName, { color: colors.textPrimary }]}>{to.name}</Text>
                    <Text style={[styles.previewVal, { color: colors.green }]}>{rp(preview.to)}</Text>
                  </View>
                  {preview.from < 0 && <Text style={[financeStyles.muted, { color: colors.red }]}>Saldo {from.name} akan menjadi minus.</Text>}
                </Card>
              )}

              {!!error && <InlineNotice message={error} />}
              {!!done && <InlineNotice tone="info" message={done} />}
            </View>
          </Entrance>
        )}

        {transfers.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title="Transfer terakhir" />
            <Card padded={false} style={styles.list}>
              {transfers.map((item, index) => (
                <View key={item.id} style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                  <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><ArrowLeftRight size={18} color={colors.accent} /></View>
                  <View style={styles.rowText}>
                    <Text numberOfLines={1} style={[styles.rowTitle, { color: colors.textPrimary }]}>{item.fromName} → {item.toName}</Text>
                    <Text numberOfLines={1} style={[styles.rowMeta, { color: colors.textSecondary }]}>
                      {[item.date ? dateFormat.format(new Date(item.date)) : null, item.fee > 0 ? `Biaya Rp${formatNumber(item.fee)}` : null, item.notes].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <Text style={[styles.rowAmount, { color: colors.textPrimary }]}>Rp{formatNumber(item.amount)}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Hapus transfer" onPress={() => setDeleteTarget(item)} hitSlop={8} style={styles.trash}>
                    <Trash2 size={17} color={colors.textMuted} />
                  </Pressable>
                </View>
              ))}
            </Card>
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
      {!loading && active.length >= 2 && (
        <View style={[styles.stickyFooter, { backgroundColor: colors.bgModal, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) }]}>
          <View style={styles.stickyRow}>
            <View style={styles.stickySummary}>
              <Text numberOfLines={1} style={[styles.stickyAmount, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                Rp{amount || '0'}
              </Text>
              <Text numberOfLines={1} style={[styles.stickyMeta, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>
                {from && to ? `${from.name} → ${to.name}` : 'Pilih dompet'}
              </Text>
            </View>
            <ActionButton
              size="sm"
              label={saving ? 'Memindahkan…' : pendingRequest ? 'Coba simpan ulang' : 'Transfer'}
              onPress={submit}
              disabled={saving}
              icon={<ArrowLeftRight size={16} color={colors.onAccent} />}
            />
          </View>
        </View>
      )}
      {deleteTarget && (
        <ConfirmDialog
          title="Hapus transfer?"
          message={`Rp${formatNumber(deleteTarget.amount)} akan dikembalikan ke ${deleteTarget.fromName} dan ditarik dari ${deleteTarget.toName}.`}
          action="Hapus transfer"
          busy={deleting}
          onConfirm={remove}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  empty: { gap: 8 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  swapRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: StyleSheet.hairlineWidth },
  swap: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  preview: { gap: 6 },
  previewTitle: { fontFamily: fonts.semibold, fontSize: 12.5 },
  previewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  previewName: { flex: 1, fontFamily: fonts.semibold, fontSize: 14.5 },
  previewVal: { fontFamily: fonts.bold, fontSize: 14.5, fontVariant: ['tabular-nums'] },
  previewArrow: { alignSelf: 'flex-start', marginLeft: 2 },
  section: { gap: 10 },
  list: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: 58 },
  rowIcon: { width: 38, height: 38, borderRadius: radius.control, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 14 },
  rowMeta: { fontFamily: fonts.regular, fontSize: 11.5 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: -8 },
  quickChip: { paddingHorizontal: 12, paddingVertical: 8, minHeight: 38, borderRadius: radius.chip, borderWidth: 1, justifyContent: 'center' },
  quickChipText: { fontSize: 12 },
  stickyFooter: { borderTopWidth: 1, paddingHorizontal: 14, paddingTop: 8 },
  stickyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stickySummary: { flex: 1, minWidth: 0, gap: 1 },
  stickyAmount: { fontSize: 15, fontVariant: ['tabular-nums'] },
  stickyMeta: { fontSize: 11.5 },
  rowAmount: { fontFamily: fonts.bold, fontSize: 13.5, fontVariant: ['tabular-nums'] },
  trash: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
