import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { CircleCheck, HandCoins, Plus, Trash2 } from 'lucide-react-native';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, SectionTitle, financeStyles, surfaceWebStyle } from '../components/FinanceUI';
import DatePickerField from '../components/DatePickerField';
import { MoneyField, TextField } from '../components/FormBits';
import { GradientCard, Nominal } from '../components/Money';
import { Entrance, ScrambleText } from '../components/RevealMotion';
import { WalletChoices } from '../components/WalletChoices';
import { fonts } from '../constants/type';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { StaleDataError, fetchWallets, getCachedWallets } from '../lib/financeData';
import type { Wallet } from '../lib/financeData';
import { debtDue, parseDeadline, settlementType, summarizeDebts } from '../lib/moneyTools';
import type { DebtKind, DueTone } from '../lib/moneyTools';
import { createDebt, deleteDebt, fetchDebts, settleDebt } from '../lib/toolsData';
import type { Debt } from '../lib/toolsData';
import { parseRupiah, localDateKey } from '../lib/transactionInput';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Debts'>;
const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
const AMBER = '#D97706';

export default function DebtsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const { showToast } = useToast();
  const userId = user?.id;
  const [debts, setDebts] = useState<Debt[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<DebtKind>('lend');
  const [formOpen, setFormOpen] = useState(false);
  const [kind, setKind] = useState<DebtKind>('lend');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [settleId, setSettleId] = useState<string | null>(null);
  const [settleWallet, setSettleWallet] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Debt | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const busy = useRef(false);
  const nowMs = Date.now();

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    if (!userId) return;
    try {
      const [list, walletData] = await Promise.all([fetchDebts(userId), fetchWallets(userId, signal, { force })]);
      if (signal?.aborted) return;
      setDebts(list);
      setWallets(walletData);
      setError('');
    } catch {
      if (!signal?.aborted) setError('Catatan utang belum bisa dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]));

  const activeWallets = wallets.filter((wallet) => !wallet.archived_at);
  const totals = useMemo(() => summarizeDebts(debts.map((item) => ({ kind: item.kind, amount: item.amount, settled: !!item.settledAt }))), [debts]);
  const open = useMemo(() => debts
    .filter((item) => item.kind === tab && !item.settledAt)
    .sort((a, b) => (a.dueDate ? new Date(a.dueDate).getTime() : Infinity) - (b.dueDate ? new Date(b.dueDate).getTime() : Infinity)), [debts, tab]);
  const settled = useMemo(() => debts.filter((item) => item.kind === tab && item.settledAt), [debts, tab]);
  const rp = (value: number) => `Rp${formatNumber(Math.abs(value))}`;
  const toneColor = (tone: DueTone) => (tone === 'overdue' ? colors.red : tone === 'soon' ? AMBER : tone === 'ok' ? colors.green : colors.textMuted);

  async function create() {
    if (!userId || busy.current) return;
    const who = person.replace(/\s+/g, ' ').trim();
    const value = parseRupiah(amount);
    const dueDate = parseDeadline(due);
    if (!who) return setError(kind === 'lend' ? 'Isi nama orang yang berutang kepada Anda.' : 'Isi nama orang yang Anda utangi.');
    if (value === null) return setError('Masukkan nominal dalam Rupiah bulat yang lebih besar dari nol.');
    if (!dueDate.ok) return setError('Jatuh tempo harus berformat YYYY-MM-DD dan tidak boleh sudah lewat, atau kosongkan.');
    let id: string;
    try {
      id = randomUUID();
    } catch {
      return setError('Penyimpanan memerlukan koneksi HTTPS atau aplikasi UangQ.');
    }
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await createDebt(userId, { id, kind, person: who.slice(0, 60), amount: value, note: note.trim().slice(0, 200) || null, dueDate: dueDate.date });
      setPerson('');
      setAmount('');
      setDue('');
      setNote('');
      setFormOpen(false);
      setTab(kind);
      showToast('Catatan tersimpan.');
      await load();
    } catch {
      setError('Catatan gagal disimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function startSettle(debt: Debt) {
    setError('');
    setSettleId(debt.id);
    setSettleWallet(activeWallets[0]?.id ?? '');
  }

  async function confirmSettle(debt: Debt) {
    if (!userId || busy.current) return;
    if (!settleWallet) return setError('Pilih dompet yang dipakai untuk pelunasan.');
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await settleDebt(userId, debt, settleWallet);
      setSettleId(null);
      showToast(`Pelunasan ${debt.person} tercatat.`);
      await load(undefined, true);
    } catch (reason) {
      if (reason instanceof StaleDataError) {
        setError(`${reason.message} Pilih dompet lain lalu coba lagi.`);
        void load(undefined, true);
      } else {
        setError('Pelunasan gagal disimpan. Periksa koneksi lalu coba lagi.');
      }
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function remove() {
    if (!userId || !deleteTarget || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await deleteDebt(userId, deleteTarget.id);
      setDeleteTarget(null);
      showToast('Catatan dihapus.', 'info');
      await load();
    } catch {
      setDeleteTarget(null);
      setError('Catatan gagal dihapus. Coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function renderDebt(debt: Debt, index: number) {
    const isLend = debt.kind === 'lend';
    const tint = isLend ? colors.green : colors.red;
    const dueInfo = debtDue(debt.dueDate ? new Date(debt.dueDate).getTime() : null, nowMs);
    const settling = settleId === debt.id;
    const done = !!debt.settledAt;
    return (
      <Entrance key={debt.id} delay={Math.min(index, 6) * 45} distance={10} duration={320} playKey={`${userId}-${tab}`}>
        <Card style={[styles.debt, done && { opacity: 0.7 }]}>
          <View style={styles.debtHead}>
            <View style={[styles.debtIcon, { backgroundColor: tint + '1F' }]}>
              {done ? <CircleCheck size={22} color={colors.green} /> : <HandCoins size={22} color={tint} />}
            </View>
            <View style={styles.debtText}>
              <Text numberOfLines={1} style={[styles.debtName, { color: colors.textPrimary }]}>{debt.person}</Text>
              <Text numberOfLines={1} style={[styles.debtMeta, { color: done ? colors.green : toneColor(dueInfo.tone) }]}>
                {done ? `Lunas ${debt.settledAt ? dateFormat.format(new Date(debt.settledAt)) : ''}` : dueInfo.label}
                {!done && debt.dueDate ? ` · ${dateFormat.format(new Date(debt.dueDate))}` : ''}
              </Text>
            </View>
            <Text style={[styles.debtAmount, { color: tint }]}>{rp(debt.amount)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Hapus catatan ${debt.person}`} onPress={() => setDeleteTarget(debt)} hitSlop={8} style={styles.iconBtn}><Trash2 size={16} color={colors.textMuted} /></Pressable>
          </View>
          {!!debt.note && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{debt.note}</Text>}
          {!done && (settling ? (
            <View style={styles.settle}>
              <Text style={[financeStyles.label, { color: colors.textPrimary }]}>{isLend ? 'Uang masuk ke dompet' : 'Dibayar dari dompet'}</Text>
              {activeWallets.length ? (
                <WalletChoices wallets={activeWallets} allWallets={wallets} selectedId={settleWallet} disabled={saving} onSelect={setSettleWallet} />
              ) : (
                <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Belum ada dompet aktif. Buat dompet dulu.</Text>
              )}
              <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
                Saldo dompet {settlementType(debt.kind) === 'income' ? 'bertambah' : 'berkurang'} {rp(debt.amount)} dan tercatat sebagai {settlementType(debt.kind) === 'income' ? 'pemasukan' : 'pengeluaran'}.
              </Text>
              <View style={styles.actions}>
                <ActionButton size="sm" label="Batal" variant="secondary" onPress={() => setSettleId(null)} disabled={saving} />
                <ActionButton size="sm" label={saving ? 'Menyimpan…' : 'Konfirmasi lunas'} onPress={() => confirmSettle(debt)} disabled={saving || !settleWallet} />
              </View>
            </View>
          ) : (
            <ActionButton size="sm" label="Tandai lunas" variant="secondary" onPress={() => startSettle(debt)} disabled={saving} icon={<CircleCheck size={16} color={colors.textPrimary} />} />
          ))}
        </Card>
      </Entrance>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader title={t('debts_title')} onBack={() => navigation.goBack()} action={<ActionButton size="sm" label={formOpen ? t('common_close') : t('common_add')} variant="secondary" onPress={() => { setError(''); setKind(tab); setFormOpen(!formOpen); }} disabled={saving} />} />
      <ScrollView contentContainerStyle={financeStyles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        {!!error && <InlineNotice message={error} />}
        {loading && <ActivityIndicator accessibilityLabel="Memuat catatan" color={colors.accent} />}

        {!loading && debts.length > 0 && (
          <Entrance distance={16} scaleFrom={0.97} duration={400} playKey={userId}>
            <GradientCard waveKey={userId}>
              <Text style={[styles.heroLabel, { color: colors.noteSoft }]}>{totals.net < 0 ? 'Utang bersih' : 'Piutang bersih'}</Text>
              <Nominal value={formatNumber(Math.abs(totals.net))} sign={totals.net < 0 ? '−' : undefined} color={colors.noteInk} max={34} highlight scramble scrambleKey={`${userId}-${totals.net}`} />
              <View style={styles.heroRow}>
                <View style={[styles.heroTile, { backgroundColor: colors.noteTileBg, borderColor: colors.noteTileBorder, borderWidth: colors.sketchInk ? 1.25 : 0 }]}>
                  <Text style={[styles.heroTileLabel, { color: colors.noteSoft, fontFamily: colors.fontMedium }]}>Mereka berutang</Text>
                  <ScrambleText text={`Rp${formatNumber(totals.owedToMe)}`} delay={200} duration={640} numberOfLines={1} adjustsFontSizeToFit style={[styles.heroTileValue, { color: colors.noteInk, fontFamily: colors.fontBold }]} />
                </View>
                <View style={[styles.heroTile, { backgroundColor: colors.noteTileBg, borderColor: colors.noteTileBorder, borderWidth: colors.sketchInk ? 1.25 : 0 }]}>
                  <Text style={[styles.heroTileLabel, { color: colors.noteSoft, fontFamily: colors.fontMedium }]}>Saya berutang</Text>
                  <ScrambleText text={`Rp${formatNumber(totals.iOwe)}`} delay={260} duration={640} numberOfLines={1} adjustsFontSizeToFit style={[styles.heroTileValue, { color: colors.noteInk, fontFamily: colors.fontBold }]} />
                </View>
              </View>
            </GradientCard>
          </Entrance>
        )}

        {formOpen && (
          <Card style={styles.form}>
            <Text accessibilityRole="header" style={[styles.formTitle, { color: colors.textPrimary }]}>Catatan baru</Text>
            <View style={financeStyles.choices}>
              <Choice label="Piutang · saya meminjamkan" selected={kind === 'lend'} onPress={() => setKind('lend')} disabled={saving} />
              <Choice label="Utang · saya meminjam" selected={kind === 'borrow'} onPress={() => setKind('borrow')} disabled={saving} />
            </View>
            <TextField label={kind === 'lend' ? 'Siapa yang berutang?' : 'Utang kepada siapa?'} value={person} onChangeText={(value) => { setPerson(value); setError(''); }} placeholder="Nama teman" maxLength={60} autoCapitalize="words" editable={!saving} />
            <MoneyField label="Nominal" value={amount} onChangeText={(value) => { setAmount(value); setError(''); }} large editable={!saving} />
            <DatePickerField
              label="Jatuh tempo (opsional)"
              value={due}
              onChange={(value) => { setDue(value); setError(''); }}
              minDate={localDateKey(new Date())}
              clearable
              placeholder="Pilih jatuh tempo"
              hint="Kosongkan jika tidak ada batas waktu."
              disabled={saving}
            />
            <TextField label="Catatan (opsional)" value={note} onChangeText={setNote} placeholder="Talangan makan malam" maxLength={200} editable={!saving} />
            <View style={styles.actions}>
              <ActionButton size="sm" label="Batal" variant="secondary" onPress={() => setFormOpen(false)} disabled={saving} />
              <ActionButton size="sm" label={saving ? 'Menyimpan…' : 'Simpan catatan'} onPress={create} disabled={saving} />
            </View>
          </Card>
        )}

        <View style={[styles.segment, { backgroundColor: colors.bgCard, borderColor: colors.surfaceBorder, borderWidth: colors.surfaceBorderWidth, borderStyle: colors.surfaceBorderStyle }, surfaceWebStyle(colors)]} accessibilityRole="radiogroup">
          {([['lend', 'Piutang'], ['borrow', 'Utang']] as const).map(([value, text]) => (
            <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: tab === value }} onPress={() => { setTab(value); setSettleId(null); }} style={[styles.segmentItem, tab === value && { backgroundColor: colors.accent }]}>
              <Text style={[styles.segmentText, { color: tab === value ? colors.onAccent : colors.textSecondary }]}>{text}</Text>
            </Pressable>
          ))}
        </View>

        {!loading && open.length === 0 && !formOpen && (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.accentSoft }]}><HandCoins size={24} color={colors.accent} /></View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>{tab === 'lend' ? 'Tidak ada piutang' : 'Tidak ada utang'}</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
              {tab === 'lend' ? 'Catat uang yang Anda talangi ke teman, lengkap dengan jatuh tempo, supaya tidak lupa menagih.' : 'Catat uang yang Anda pinjam supaya tidak lupa membayar tepat waktu.'}
            </Text>
            <ActionButton label="Tambah catatan" onPress={() => { setKind(tab); setFormOpen(true); }} icon={<Plus size={17} color={colors.onAccent} />} />
          </Card>
        )}

        {open.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title={tab === 'lend' ? 'Belum dilunasi' : 'Belum Anda bayar'} />
            {open.map(renderDebt)}
          </View>
        )}

        {settled.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title={`Sudah lunas (${settled.length})`} action={showSettled ? 'Sembunyikan' : 'Tampilkan'} onAction={() => setShowSettled(!showSettled)} />
            {showSettled && settled.map(renderDebt)}
          </View>
        )}
      </ScrollView>
      {deleteTarget && <ConfirmDialog title="Hapus catatan?" message={`Catatan ${deleteTarget.person} (${rp(deleteTarget.amount)}) dihapus. Transaksi pelunasan yang sudah tercatat tidak ikut terhapus.`} action="Hapus catatan" busy={saving} onConfirm={remove} onCancel={() => setDeleteTarget(null)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  heroRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  heroTile: { flex: 1, minWidth: 0, padding: 10, gap: 2, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.14)' },
  heroTileLabel: { fontFamily: fonts.medium, fontSize: 11 },
  heroTileValue: { fontFamily: fonts.bold, fontSize: 14, fontVariant: ['tabular-nums'] },
  form: { gap: 10 },
  formTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 3 },
  segmentItem: { flex: 1, minHeight: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: fonts.bold, fontSize: 13.5 },
  empty: { gap: 8, alignItems: 'flex-start' },
  emptyIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  section: { gap: 8 },
  debt: { gap: 8 },
  debtHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  debtIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  debtText: { flex: 1, minWidth: 0, gap: 1 },
  debtName: { fontFamily: fonts.bold, fontSize: 15 },
  debtMeta: { fontFamily: fonts.medium, fontSize: 12 },
  debtAmount: { fontFamily: fonts.bold, fontSize: 14.5, fontVariant: ['tabular-nums'] },
  iconBtn: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  settle: { gap: 10 },
});
