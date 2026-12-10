import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { CircleCheck, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react-native';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, SectionTitle, financeStyles } from '../components/FinanceUI';
import DatePickerField from '../components/DatePickerField';
import { MoneyField, ProgressBar, TextField } from '../components/FormBits';
import { GradientCard, Nominal } from '../components/Money';
import { Entrance } from '../components/RevealMotion';
import { WalletChoices } from '../components/WalletChoices';
import { fonts } from '../constants/type';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrivacy } from '../context/PrivacyContext';
import { useTheme } from '../context/ThemeContext';
import { fetchWallets, getCachedWallets } from '../lib/financeData';
import type { Wallet } from '../lib/financeData';
import { notifySuccess, tapLight } from '../lib/haptics';
import { goalProgress, parseDeadline } from '../lib/moneyTools';
import { adjustGoalWithOptionalWallet, createGoal, deleteGoal, fetchGoals, updateGoal } from '../lib/toolsData';
import type { Goal } from '../lib/toolsData';
import { parseRupiah, localDateKey } from '../lib/transactionInput';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Goals'>;
const QUICK_AMOUNTS = [50_000, 100_000, 500_000, 1_000_000];

export default function GoalsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const { showAmounts, hiddenMask } = usePrivacy();
  const userId = user?.id;
  const [goals, setGoals] = useState<Goal[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [deadline, setDeadline] = useState('');
  const [saving, setSaving] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [mode, setMode] = useState<'add' | 'take'>('add');
  const [amount, setAmount] = useState('');
  const [linkWallet, setLinkWallet] = useState(false);
  const [linkedWalletId, setLinkedWalletId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);
  const busy = useRef(false);
  const nowMs = Date.now();

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!userId) return;
    try {
      const [data, walletData] = await Promise.all([fetchGoals(userId), fetchWallets(userId, signal)]);
      if (signal?.aborted) return;
      setGoals(data);
      setWallets(walletData);
      const firstActive = walletData.find((w) => !w.archived_at)?.id ?? '';
      setLinkedWalletId((prev) => prev || firstActive);
      setError('');
    } catch {
      if (!signal?.aborted) setError('Target tabungan belum bisa dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]));

  const activeWallets = useMemo(() => wallets.filter((w) => !w.archived_at), [wallets]);
  const totals = useMemo(() => goals.reduce((sum, goal) => ({ saved: sum.saved + goal.saved, target: sum.target + goal.target }), { saved: 0, target: 0 }), [goals]);
  const rp = (value: number) => `Rp${showAmounts ? formatNumber(value) : hiddenMask}`;

  function startEditGoal(goal: Goal) {
    tapLight();
    setError('');
    setEditingGoal(goal);
    setName(goal.name);
    setTarget(formatNumber(goal.target));
    setDeadline(goal.deadline ? localDateKey(new Date(goal.deadline)) : '');
    setFormOpen(true);
  }

  async function saveGoalForm() {
    if (!userId || busy.current) return;
    const trimmed = name.replace(/\s+/g, ' ').trim();
    const goal = parseRupiah(target);
    const due = parseDeadline(deadline);
    if (!trimmed) return setError('Beri nama target, misalnya Dana Darurat.');
    if (goal === null) return setError('Masukkan target nominal dalam Rupiah bulat yang lebih besar dari nol.');
    if (!due.ok) return setError('Tenggat harus berformat YYYY-MM-DD dan tidak boleh sudah lewat, atau kosongkan.');
    let id = editingGoal?.id ?? '';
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
      if (editingGoal) {
        await updateGoal(userId, editingGoal.id, { name: trimmed.slice(0, 60), target: goal, deadline: due.date });
      } else {
        await createGoal(userId, { id, name: trimmed.slice(0, 60), target: goal, deadline: due.date });
      }
      notifySuccess();
      setEditingGoal(null);
      setName('');
      setTarget('');
      setDeadline('');
      setFormOpen(false);
      await load();
    } catch {
      setError('Target gagal disimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function applyAmount(goal: Goal) {
    if (!userId || busy.current) return;
    const value = parseRupiah(amount);
    if (value === null) return setError('Masukkan nominal dalam Rupiah bulat yang lebih besar dari nol.');
    if (mode === 'take' && value > goal.saved) return setError(`Dana terkumpul hanya ${rp(goal.saved)}.`);
    if (linkWallet && !linkedWalletId) return setError('Pilih dompet yang ingin ditautkan.');
    let txId = '';
    if (linkWallet) {
      try {
        txId = randomUUID();
      } catch {
        return setError('Penyimpanan memerlukan koneksi HTTPS atau aplikasi UangQ.');
      }
    }
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await adjustGoalWithOptionalWallet(
        userId,
        goal,
        mode === 'add' ? value : -value,
        txId,
        linkWallet ? linkedWalletId : null,
      );
      notifySuccess();
      setOpenId(null);
      setAmount('');
      await load();
    } catch {
      setError('Perubahan gagal disimpan. Periksa koneksi lalu coba lagi.');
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
      await deleteGoal(userId, deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch {
      setDeleteTarget(null);
      setError('Target gagal dihapus. Coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader
        title={t('goals_title')}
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
                setEditingGoal(null);
              } else {
                setEditingGoal(null);
                setName('');
                setTarget('');
                setDeadline('');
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
        refreshControl={<RefreshControl refreshing={loading && goals.length > 0} onRefresh={() => void load()} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {!!error && <InlineNotice message={error} />}
        {loading && <ActivityIndicator accessibilityLabel="Memuat target" color={colors.accent} />}

        {!loading && goals.length > 0 && (
          <Entrance distance={16} scaleFrom={0.97} duration={400} playKey={userId}>
            <GradientCard waveKey={userId}>
              <Text style={[styles.heroLabel, { color: colors.noteSoft }]}>Total terkumpul · {goals.length} target</Text>
              <Nominal value={showAmounts ? formatNumber(totals.saved) : hiddenMask} color={colors.noteInk} max={34} highlight scramble={showAmounts} scrambleKey={`${userId}-${totals.saved}`} />
              <Text style={[styles.heroMeta, { color: colors.noteSoft }]}>dari target {rp(totals.target)}</Text>
            </GradientCard>
          </Entrance>
        )}

        {formOpen && (
          <Card style={styles.form}>
            <Text accessibilityRole="header" style={[styles.formTitle, { color: colors.textPrimary }]}>{editingGoal ? t('goal_editTitle') : 'Target baru'}</Text>
            <TextField label="Nama target" value={name} onChangeText={(value) => { setName(value); setError(''); }} placeholder="Dana darurat, liburan, gadget baru…" maxLength={60} editable={!saving} />
            <MoneyField label="Target nominal" value={target} onChangeText={(value) => { setTarget(value); setError(''); }} large editable={!saving} />
            <DatePickerField
              label="Tenggat (opsional)"
              value={deadline}
              onChange={(value) => { setDeadline(value); setError(''); }}
              minDate={localDateKey(new Date())}
              clearable
              placeholder="Pilih tanggal tenggat"
              hint="Dengan tenggat, UangQ menghitung berapa yang perlu disisihkan tiap bulan."
              disabled={saving}
            />
            <View style={styles.formActions}>
              <ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={() => { setFormOpen(false); setEditingGoal(null); }} disabled={saving} />
              <ActionButton size="sm" label={saving ? t('common_saving') : t('common_save')} onPress={() => void saveGoalForm()} disabled={saving} />
            </View>
          </Card>
        )}

        {!loading && goals.length === 0 && !formOpen && (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.accentSoft }]}><PiggyBank size={24} color={colors.accent} /></View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Belum ada target tabungan</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Buat target seperti Dana Darurat atau Liburan, lalu setor sedikit demi sedikit dan pantau kemajuannya.</Text>
            <ActionButton label="Buat target pertama" onPress={() => setFormOpen(true)} icon={<Plus size={17} color={colors.onAccent} />} />
          </Card>
        )}

        {goals.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title="Target Anda" />
            {goals.map((goal, index) => {
              const progress = goalProgress(goal.target, goal.saved, goal.deadline ? new Date(goal.deadline).getTime() : null, nowMs);
              const tint = progress.done ? colors.green : progress.overdue ? colors.red : colors.accent;
              const open = openId === goal.id;
              return (
                <Entrance key={goal.id} delay={Math.min(index, 6) * 50} distance={10} duration={320} playKey={userId}>
                  <Card style={styles.goal}>
                    <View style={styles.goalHead}>
                      <View style={[styles.goalIcon, { backgroundColor: tint + '1F' }]}>
                        {progress.done ? <CircleCheck size={22} color={tint} /> : <PiggyBank size={22} color={tint} />}
                      </View>
                      <View style={styles.goalText}>
                        <Text numberOfLines={1} style={[styles.goalName, { color: colors.textPrimary }]}>{goal.name}</Text>
                        <Text numberOfLines={1} style={[styles.goalMeta, { color: colors.textSecondary }]}>{rp(goal.saved)} dari {rp(goal.target)}</Text>
                      </View>
                      <View style={[styles.pill, { backgroundColor: tint + '22' }]}><Text style={[styles.pillText, { color: tint }]}>{progress.percent}%</Text></View>
                      <Pressable accessibilityRole="button" accessibilityLabel={`${t('goal_edit')} ${goal.name}`} onPress={() => startEditGoal(goal)} hitSlop={8} style={styles.iconBtn}><Pencil size={16} color={colors.textMuted} /></Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Hapus target ${goal.name}`} onPress={() => setDeleteTarget(goal)} hitSlop={8} style={styles.iconBtn}><Trash2 size={16} color={colors.textMuted} /></Pressable>
                    </View>
                    <ProgressBar ratio={progress.ratio} color={tint} height={10} />
                    <Text style={[styles.goalFoot, { color: progress.overdue ? colors.red : colors.textSecondary }]}>
                      {progress.done
                        ? 'Target tercapai. Selamat!'
                        : progress.overdue
                          ? `Lewat tenggat ${-(progress.daysLeft ?? 0)} hari · kurang ${rp(progress.remaining)}`
                          : progress.daysLeft !== null
                            ? `Kurang ${rp(progress.remaining)} · ${progress.daysLeft} hari lagi${progress.perMonth ? ` · sisihkan ${rp(progress.perMonth)}/bulan` : ''}`
                            : `Kurang ${rp(progress.remaining)}`}
                    </Text>
                    {open ? (
                      <View style={styles.adjust}>
                        <View style={financeStyles.choices}>
                          <Choice label="Setor" selected={mode === 'add'} onPress={() => setMode('add')} disabled={saving} />
                          <Choice label="Tarik" selected={mode === 'take'} onPress={() => setMode('take')} disabled={saving || goal.saved === 0} />
                        </View>
                        <MoneyField label={mode === 'add' ? 'Nominal setoran' : 'Nominal penarikan'} value={amount} onChangeText={(value) => { setAmount(value); setError(''); }} editable={!saving} />
                        <View style={financeStyles.choices}>
                          {QUICK_AMOUNTS.map((value) => <Choice key={value} label={`+${formatNumber(value)}`} selected={false} onPress={() => setAmount(String(value))} disabled={saving} />)}
                        </View>
                        {activeWallets.length > 0 && (
                          <View style={styles.linkWalletBox}>
                            <View style={styles.linkWalletRow}>
                              <Text style={[financeStyles.muted, { flex: 1, color: colors.textSecondary }]}>{t('goal_linkWallet')}</Text>
                              <Switch
                                value={linkWallet}
                                onValueChange={setLinkWallet}
                                disabled={saving}
                                trackColor={{ false: colors.border, true: colors.accent }}
                                thumbColor={colors.onAccent}
                              />
                            </View>
                            {linkWallet && (
                              <WalletChoices wallets={activeWallets} allWallets={wallets} selectedId={linkedWalletId} disabled={saving} onSelect={setLinkedWalletId} />
                            )}
                          </View>
                        )}
                        <View style={styles.formActions}>
                          <ActionButton size="sm" label="Batal" variant="secondary" onPress={() => { setOpenId(null); setAmount(''); }} disabled={saving} />
                          <ActionButton size="sm" label={saving ? 'Menyimpan…' : mode === 'add' ? 'Setor' : 'Tarik'} onPress={() => applyAmount(goal)} disabled={saving} />
                        </View>
                      </View>
                    ) : (
                      <ActionButton size="sm" label="Setor / tarik dana" variant="secondary" onPress={() => { setOpenId(goal.id); setMode('add'); setAmount(''); setError(''); }} disabled={saving} />
                    )}
                  </Card>
                </Entrance>
              );
            })}
            <Text style={[financeStyles.muted, { color: colors.textMuted }]}>Dana terkumpul dicatat terpisah dan tidak mengubah saldo dompet.</Text>
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
      {deleteTarget && <ConfirmDialog title="Hapus target?" message={`Target ${deleteTarget.name} dan catatan dana ${rp(deleteTarget.saved)} akan dihapus. Saldo dompet tidak berubah.`} action="Hapus target" busy={saving} onConfirm={remove} onCancel={() => setDeleteTarget(null)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  heroMeta: { fontFamily: fonts.medium, fontSize: 12.5, marginTop: 2 },
  form: { gap: 10 },
  formTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  formActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  empty: { gap: 8, alignItems: 'flex-start' },
  emptyIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  section: { gap: 8 },
  goal: { gap: 8 },
  goalHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  goalIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  goalText: { flex: 1, minWidth: 0, gap: 1 },
  goalName: { fontFamily: fonts.bold, fontSize: 14.5 },
  goalMeta: { fontFamily: fonts.regular, fontSize: 12.5 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontFamily: fonts.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  goalFoot: { fontFamily: fonts.medium, fontSize: 12.5, lineHeight: 18 },
  adjust: { gap: 12 },
  linkWalletBox: { gap: 8 },
  linkWalletRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
