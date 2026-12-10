import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { CircleCheck, HandCoins, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, SectionTitle, financeStyles, surfaceWebStyle } from '../components/FinanceUI';
import DatePickerField from '../components/DatePickerField';
import { MoneyField, ProgressBar, TextField } from '../components/FormBits';
import { GradientCard, Nominal } from '../components/Money';
import { Entrance, ScrambleText } from '../components/RevealMotion';
import { WalletChoices } from '../components/WalletChoices';
import { fonts } from '../constants/type';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrivacy } from '../context/PrivacyContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { StaleDataError, fetchWallets, getCachedWallets } from '../lib/financeData';
import type { Wallet } from '../lib/financeData';
import { notifySuccess, tapLight } from '../lib/haptics';
import { debtDue, debtRemaining, parseDeadline, settlementType, summarizeDebts } from '../lib/moneyTools';
import type { DebtKind, DueTone } from '../lib/moneyTools';
import { createDebt, deleteDebt, fetchDebts, payDebtPartial, updateDebt } from '../lib/toolsData';
import type { Debt } from '../lib/toolsData';
import { parseRupiah, localDateKey } from '../lib/transactionInput';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Debts'>;

export default function DebtsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { locale, t } = useLanguage();
  const { showAmounts, hiddenMask } = usePrivacy();
  const { showToast } = useToast();
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }), [locale]);
  const userId = user?.id;
  const [debts, setDebts] = useState<Debt[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<DebtKind>('lend');
  const [formOpen, setFormOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [kind, setKind] = useState<DebtKind>('lend');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [settleId, setSettleId] = useState<string | null>(null);
  const [settleWallet, setSettleWallet] = useState('');
  const [settleMode, setSettleMode] = useState<'full' | 'partial'>('full');
  const [partialAmount, setPartialAmount] = useState('');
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
  const totals = useMemo(() => summarizeDebts(debts.map((item) => ({ kind: item.kind, amount: item.amount, paidAmount: item.paidAmount, settled: !!item.settledAt }))), [debts]);
  const open = useMemo(() => debts
    .filter((item) => item.kind === tab && !item.settledAt)
    .sort((a, b) => (a.dueDate ? new Date(a.dueDate).getTime() : Infinity) - (b.dueDate ? new Date(b.dueDate).getTime() : Infinity)), [debts, tab]);
  const settled = useMemo(() => debts.filter((item) => item.kind === tab && item.settledAt), [debts, tab]);
  const rp = (value: number) => `Rp${showAmounts ? formatNumber(Math.abs(value)) : hiddenMask}`;
  const toneColor = (tone: DueTone) => (tone === 'overdue' ? colors.red : tone === 'soon' ? colors.warning : tone === 'ok' ? colors.green : colors.textMuted);

  function startEditDebt(debt: Debt) {
    tapLight();
    setError('');
    setEditingDebt(debt);
    setKind(debt.kind);
    setPerson(debt.person);
    setAmount(formatNumber(debt.amount));
    setDue(debt.dueDate ? localDateKey(new Date(debt.dueDate)) : '');
    setNote(debt.note ?? '');
    setFormOpen(true);
  }

  async function saveDebtForm() {
    if (!userId || busy.current) return;
    const who = person.replace(/\s+/g, ' ').trim();
    const value = parseRupiah(amount);
    const dueDate = parseDeadline(due);
    if (!who) return setError(kind === 'lend' ? 'Isi nama orang yang berutang kepada Anda.' : 'Isi nama orang yang Anda utangi.');
    if (value === null) return setError('Masukkan nominal dalam Rupiah bulat yang lebih besar dari nol.');
    if (editingDebt && value < editingDebt.paidAmount) return setError(`Nominal tidak boleh kurang dari yang sudah terbayar (${rp(editingDebt.paidAmount)}).`);
    if (!dueDate.ok) return setError('Jatuh tempo harus berformat YYYY-MM-DD dan tidak boleh sudah lewat, atau kosongkan.');
    let id = editingDebt?.id ?? '';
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
    try {
      if (editingDebt) {
        await updateDebt(userId, editingDebt.id, { person: who.slice(0, 60), amount: value, note: note.trim().slice(0, 200) || null, dueDate: dueDate.date });
      } else {
        await createDebt(userId, { id, kind, person: who.slice(0, 60), amount: value, note: note.trim().slice(0, 200) || null, dueDate: dueDate.date });
      }
      notifySuccess();
      setEditingDebt(null);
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
    tapLight();
    setError('');
    setSettleId(debt.id);
    setSettleWallet(activeWallets[0]?.id ?? '');
    setSettleMode('full');
    setPartialAmount('');
  }

  async function confirmSettle(debt: Debt) {
    if (!userId || busy.current) return;
    if (!settleWallet) return setError('Pilih dompet yang dipakai untuk pelunasan.');
    const remaining = debtRemaining(debt.amount, debt.paidAmount);
    const payAmount = settleMode === 'full' ? remaining : parseRupiah(partialAmount);
    if (payAmount === null || payAmount <= 0) return setError('Masukkan nominal cicilan yang valid.');
    if (payAmount > remaining) return setError(`Maksimal sisa pembayaran ${rp(remaining)}.`);
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await payDebtPartial(userId, debt, payAmount, settleWallet);
      notifySuccess();
      setSettleId(null);
      setPartialAmount('');
      showToast(`Pembayaran ${debt.person} tercatat.`);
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
    const remaining = debtRemaining(debt.amount, debt.paidAmount);
    const paidRatio = debt.amount > 0 ? Math.min(1, debt.paidAmount / debt.amount) : 0;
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
            <Text style={[styles.debtAmount, { color: tint }]}>{rp(done ? debt.amount : remaining)}</Text>
            {!done && (
              <Pressable accessibilityRole="button" accessibilityLabel={`${t('debt_edit')} ${debt.person}`} onPress={() => startEditDebt(debt)} hitSlop={8} style={styles.iconBtn}>
                <Pencil size={15} color={colors.textMuted} />
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel={`Hapus catatan ${debt.person}`} onPress={() => setDeleteTarget(debt)} hitSlop={8} style={styles.iconBtn}><Trash2 size={16} color={colors.textMuted} /></Pressable>
          </View>
          {!done && debt.paidAmount > 0 && (
            <View style={{ gap: 4 }}>
              <ProgressBar ratio={paidRatio} color={tint} height={7} />
              <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
                {t('debt_paidProgress', { paid: rp(debt.paidAmount), total: rp(debt.amount), remaining: rp(remaining) })}
              </Text>
            </View>
          )}
          {!!debt.note && <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{debt.note}</Text>}
          {!done && (settling ? (
            <View style={styles.settle}>
              <View style={financeStyles.choices}>
                <Choice label={t('debt_fullPay')} selected={settleMode === 'full'} onPress={() => setSettleMode('full')} disabled={saving} />
                <Choice label={t('debt_partialPay')} selected={settleMode === 'partial'} onPress={() => setSettleMode('partial')} disabled={saving} />
              </View>
              {settleMode === 'partial' && (
                <MoneyField label={t('debt_payAmount')} value={partialAmount} onChangeText={(v) => { setPartialAmount(v); setError(''); }} editable={!saving} />
              )}
              <Text style={[financeStyles.label, { color: colors.textPrimary }]}>{isLend ? 'Uang masuk ke dompet' : 'Dibayar dari dompet'}</Text>
              {activeWallets.length ? (
                <WalletChoices wallets={activeWallets} allWallets={wallets} selectedId={settleWallet} disabled={saving} onSelect={setSettleWallet} />
              ) : (
                <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Belum ada dompet aktif. Buat dompet dulu.</Text>
              )}
              <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
                Saldo dompet {settlementType(debt.kind) === 'income' ? 'bertambah' : 'berkurang'} {settleMode === 'full' ? rp(remaining) : (parseRupiah(partialAmount) ? rp(parseRupiah(partialAmount)!) : 'Rp0')} dan tercatat sebagai {settlementType(debt.kind) === 'income' ? 'pemasukan' : 'pengeluaran'}.
              </Text>
              <View style={styles.actions}>
                <ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={() => setSettleId(null)} disabled={saving} />
                <ActionButton size="sm" label={saving ? t('common_saving') : 'Konfirmasi bayar'} onPress={() => confirmSettle(debt)} disabled={saving || !settleWallet} />
              </View>
            </View>
          ) : (
            <ActionButton size="sm" label="Bayar / tandai lunas" variant="secondary" onPress={() => startSettle(debt)} disabled={saving} icon={<CircleCheck size={16} color={colors.textPrimary} />} />
          ))}
        </Card>
      </Entrance>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader
        title={t('debts_title')}
        onBack={() => navigation.goBack()}
        action={(
          <ActionButton
            size="sm"
            label={formOpen ? t('common_close') : t('common_add')}
            variant="secondary"
            onPress={() => {
              setError('');
              if (formOpen) {
                setFormOpen(false);
                setEditingDebt(null);
              } else {
                setEditingDebt(null);
                setKind(tab);
                setPerson('');
                setAmount('');
                setDue('');
                setNote('');
                setFormOpen(true);
              }
            }}
            disabled={saving}
          />
        )}
      />
      <KeyboardAvoidingView style={financeStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
      <ScrollView
        contentContainerStyle={financeStyles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && debts.length > 0} onRefresh={() => void load(undefined, true)} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {!!error && <InlineNotice message={error} />}
        {loading && <ActivityIndicator accessibilityLabel="Memuat catatan" color={colors.accent} />}

        {!loading && debts.length > 0 && (
          <Entrance distance={16} scaleFrom={0.97} duration={400} playKey={userId}>
            <GradientCard waveKey={userId}>
              <Text style={[styles.heroLabel, { color: colors.noteSoft }]}>{totals.net < 0 ? 'Utang bersih' : 'Piutang bersih'}</Text>
              <Nominal value={showAmounts ? formatNumber(Math.abs(totals.net)) : hiddenMask} sign={totals.net < 0 ? '−' : undefined} color={colors.noteInk} max={34} highlight scramble={showAmounts} scrambleKey={`${userId}-${totals.net}`} />
              <View style={styles.heroRow}>
                <View style={[styles.heroTile, { backgroundColor: colors.noteTileBg, borderColor: colors.noteTileBorder, borderWidth: colors.sketchInk ? 1.25 : 0 }]}>
                  <Text style={[styles.heroTileLabel, { color: colors.noteSoft, fontFamily: colors.fontMedium }]}>Mereka berutang</Text>
                  <ScrambleText text={rp(totals.owedToMe)} active={showAmounts} delay={200} duration={640} numberOfLines={1} adjustsFontSizeToFit style={[styles.heroTileValue, { color: colors.noteInk, fontFamily: colors.fontBold }]} />
                </View>
                <View style={[styles.heroTile, { backgroundColor: colors.noteTileBg, borderColor: colors.noteTileBorder, borderWidth: colors.sketchInk ? 1.25 : 0 }]}>
                  <Text style={[styles.heroTileLabel, { color: colors.noteSoft, fontFamily: colors.fontMedium }]}>Saya berutang</Text>
                  <ScrambleText text={rp(totals.iOwe)} active={showAmounts} delay={260} duration={640} numberOfLines={1} adjustsFontSizeToFit style={[styles.heroTileValue, { color: colors.noteInk, fontFamily: colors.fontBold }]} />
                </View>
              </View>
            </GradientCard>
          </Entrance>
        )}

        {formOpen && (
          <Card style={styles.form}>
            <Text accessibilityRole="header" style={[styles.formTitle, { color: colors.textPrimary }]}>{editingDebt ? t('debt_editTitle') : 'Catatan baru'}</Text>
            {!editingDebt && (
              <View style={financeStyles.choices}>
                <Choice label="Piutang · saya meminjamkan" selected={kind === 'lend'} onPress={() => setKind('lend')} disabled={saving} />
                <Choice label="Utang · saya meminjam" selected={kind === 'borrow'} onPress={() => setKind('borrow')} disabled={saving} />
              </View>
            )}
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
              <ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={() => { setFormOpen(false); setEditingDebt(null); }} disabled={saving} />
              <ActionButton size="sm" label={saving ? t('common_saving') : t('common_save')} onPress={() => void saveDebtForm()} disabled={saving} />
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
      </KeyboardAvoidingView>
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
  segmentItem: { flex: 1, minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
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
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  settle: { gap: 10 },
});
