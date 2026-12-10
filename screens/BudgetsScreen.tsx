import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Pencil, Plus, Target, Trash2 } from 'lucide-react-native';
import { CategoryIcon } from '../components/CategoryIcon';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, SectionTitle, financeStyles } from '../components/FinanceUI';
import { MoneyField, ProgressBar } from '../components/FormBits';
import { GradientCard, Nominal } from '../components/Money';
import { Entrance } from '../components/RevealMotion';
import { fonts } from '../constants/type';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../context/CategoriesContext';
import { useLanguage } from '../context/LanguageContext';
import { usePrivacy } from '../context/PrivacyContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { fetchAllTransactions } from '../lib/financeData';
import { spendingByCategory, summarizeBudgets } from '../lib/moneyTools';
import type { BudgetTone } from '../lib/moneyTools';
import { deleteBudget, fetchBudgets, fetchTransferFees, saveBudget } from '../lib/toolsData';
import type { Budget } from '../lib/toolsData';
import { parseRupiah } from '../lib/transactionInput';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Budgets'>;

export default function BudgetsScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { locale, t } = useLanguage();
  const { showAmounts, hiddenMask } = usePrivacy();
  const { showToast } = useToast();
  const monthFormat = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }), [locale]);
  const { expense: expenseCategories } = useCategories();
  const userId = user?.id;
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [spending, setSpending] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const busy = useRef(false);
  const now = new Date();

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!userId) return;
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth(), 1);
    const to = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    try {
      const [saved, rows, fees] = await Promise.all([
        fetchBudgets(userId),
        fetchAllTransactions(userId, { from, to }),
        fetchTransferFees(userId, { from, to }),
      ]);
      if (signal?.aborted) return;
      setBudgets(saved);
      setSpending(spendingByCategory([...rows, ...fees]));
      setError('');
    } catch {
      if (!signal?.aborted) setError('Anggaran belum bisa dimuat. Periksa koneksi lalu coba lagi.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]));

  const summary = useMemo(() => summarizeBudgets(budgets, spending), [budgets, spending]);
  const available = expenseCategories.filter((name) => !budgets.some((budget) => budget.category === name));
  const toneColor = (tone: BudgetTone) => (tone === 'over' ? colors.red : tone === 'warn' ? colors.warning : colors.green);

  function openAdd() {
    setEditing(null);
    setCategory(available[0] ?? '');
    setLimit('');
    setError('');
    setFormOpen(true);
  }

  function openEdit(name: string, current: number) {
    setEditing(name);
    setCategory(name);
    setLimit(String(current));
    setError('');
    setFormOpen(true);
  }

  async function save() {
    if (!userId || busy.current) return;
    const value = parseRupiah(limit);
    if (!category) return setError('Pilih kategori yang ingin dibatasi.');
    if (value === null) return setError('Masukkan batas anggaran dalam Rupiah bulat yang lebih besar dari nol.');
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await saveBudget(userId, category, value);
      setFormOpen(false);
      setEditing(null);
      await load();
    } catch {
      setError('Anggaran gagal disimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function remove() {
    if (!userId || !deleteTarget || busy.current) return;
    const removed = budgets.find((item) => item.category === deleteTarget);
    busy.current = true;
    setSaving(true);
    try {
      await deleteBudget(userId, deleteTarget);
      setDeleteTarget(null);
      await load();
      showToast(
        t('toast_budgetDeleted'),
        'info',
        removed
          ? {
            label: t('toast_undo'),
            onPress: async () => {
              try {
                await saveBudget(userId, removed.category, removed.limit);
                await load();
                showToast(t('toast_budgetRestored'));
              } catch {
                showToast(t('toast_undoFailed'), 'error');
              }
            },
          }
          : undefined,
      );
    } catch {
      setDeleteTarget(null);
      setError('Anggaran gagal dihapus. Coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const rp = (value: number) => `Rp${showAmounts ? formatNumber(Math.abs(value)) : hiddenMask}`;

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader title={t('budgets_title')} onBack={() => navigation.goBack()} action={<ActionButton size="sm" label={formOpen ? t('common_close') : t('common_add')} variant="secondary" onPress={() => (formOpen ? setFormOpen(false) : openAdd())} disabled={saving || (!formOpen && !available.length)} />} />
      <KeyboardAvoidingView style={financeStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
      <ScrollView
        contentContainerStyle={financeStyles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && budgets.length > 0} onRefresh={() => void load()} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {!!error && <InlineNotice message={error} onRetry={() => void load()} />}
        {loading && <ActivityIndicator accessibilityLabel="Memuat anggaran" color={colors.accent} />}

        {!loading && budgets.length > 0 && (
          <Entrance distance={16} scaleFrom={0.97} duration={400} playKey={userId}>
            <GradientCard waveKey={userId}>
              <Text style={[styles.heroLabel, { color: colors.noteSoft }]}>{summary.totalRemaining < 0 ? 'Melebihi anggaran' : 'Sisa anggaran'} · {monthFormat.format(now)}</Text>
              <Nominal value={showAmounts ? formatNumber(Math.abs(summary.totalRemaining)) : hiddenMask} sign={summary.totalRemaining < 0 ? '−' : undefined} color={colors.noteInk} max={34} highlight scramble={showAmounts} scrambleKey={`${userId}-${summary.totalRemaining}`} />
              <View style={[styles.heroTrack, { backgroundColor: colors.noteTileBg, borderColor: colors.noteTileBorder, borderWidth: colors.sketchInk ? 1 : 0 }]}>
                <View style={[styles.heroFill, { backgroundColor: colors.sketchInk ? (colors.noteHighlight ?? '#FCE96A') : colors.noteInk, width: `${Math.min(100, summary.totalLimit > 0 ? (summary.totalSpent / summary.totalLimit) * 100 : 0)}%` }]} />
              </View>
              <Text style={[styles.heroMeta, { color: colors.noteSoft }]}>Terpakai {rp(summary.totalSpent)} dari {rp(summary.totalLimit)}{summary.overCount > 0 ? ` · ${summary.overCount} kategori melewati batas` : ''}</Text>
            </GradientCard>
          </Entrance>
        )}

        {formOpen && (
          <Card style={styles.form}>
            <Text accessibilityRole="header" style={[styles.formTitle, { color: colors.textPrimary }]}>{editing ? `Ubah anggaran ${editing}` : 'Anggaran baru'}</Text>
            {!editing && (
              <View style={financeStyles.field}>
                <Text style={[financeStyles.label, { color: colors.textPrimary }]}>Kategori</Text>
                <View style={financeStyles.choices}>
                  {available.map((name) => <Choice key={name} label={name} selected={category === name} disabled={saving} onPress={() => setCategory(name)} />)}
                </View>
              </View>
            )}
            <MoneyField label="Batas per bulan" value={limit} onChangeText={(value) => { setLimit(value); setError(''); }} hint="Anggaran dihitung dari pengeluaran tiap tanggal 1 sampai akhir bulan." large editable={!saving} />
            <View style={styles.formActions}>
              <ActionButton size="sm" label="Batal" variant="secondary" onPress={() => setFormOpen(false)} disabled={saving} />
              <ActionButton size="sm" label={saving ? 'Menyimpan…' : 'Simpan anggaran'} onPress={save} disabled={saving} />
            </View>
          </Card>
        )}

        {!loading && budgets.length === 0 && !formOpen && (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.accentSoft }]}><Target size={24} color={colors.accent} /></View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Belum ada anggaran</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Batasi belanja tiap kategori, misalnya Makanan &amp; Minuman Rp1.500.000 per bulan. UangQ menunjukkan sisanya dan memberi tanda sebelum Anda kebablasan.</Text>
            <ActionButton label="Buat anggaran pertama" onPress={openAdd} icon={<Plus size={17} color={colors.onAccent} />} />
          </Card>
        )}

        {summary.items.length > 0 && (
          <View style={styles.section}>
            <SectionTitle title="Per kategori" />
            {summary.items.map((item, index) => {
              const tint = toneColor(item.tone);
              return (
                <Entrance key={item.category} delay={Math.min(index, 6) * 50} distance={10} duration={320} playKey={userId}>
                  <Card style={styles.budget}>
                    <View style={styles.budgetHead}>
                      <CategoryIcon name={item.category} type="expense" size={40} />
                      <View style={styles.budgetText}>
                        <Text numberOfLines={1} style={[styles.budgetName, { color: colors.textPrimary }]}>{item.category}</Text>
                        <Text numberOfLines={1} style={[styles.budgetMeta, { color: colors.textSecondary }]}>{rp(item.spent)} dari {rp(item.limit)}</Text>
                      </View>
                      <View style={[styles.pill, { backgroundColor: tint + '22' }]}><Text style={[styles.pillText, { color: tint }]}>{item.percent}%</Text></View>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Ubah anggaran ${item.category}`} onPress={() => openEdit(item.category, item.limit)} hitSlop={8} style={styles.iconBtn}><Pencil size={16} color={colors.textMuted} /></Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel={`Hapus anggaran ${item.category}`} onPress={() => setDeleteTarget(item.category)} hitSlop={8} style={styles.iconBtn}><Trash2 size={16} color={colors.textMuted} /></Pressable>
                    </View>
                    <ProgressBar ratio={item.ratio} color={tint} />
                    <Text style={[styles.budgetFoot, { color: item.tone === 'over' ? colors.red : colors.textSecondary }]}>
                      {item.remaining >= 0 ? `Sisa ${rp(item.remaining)}` : `Lewat ${rp(item.remaining)}`}
                      {item.tone === 'warn' ? ' · hampir habis' : ''}
                    </Text>
                  </Card>
                </Entrance>
              );
            })}
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
      {deleteTarget && <ConfirmDialog title="Hapus anggaran?" message={`Batas anggaran ${deleteTarget} dihapus. Transaksinya tetap aman.`} action="Hapus anggaran" busy={saving} onConfirm={remove} onCancel={() => setDeleteTarget(null)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  heroTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden', marginTop: 8 },
  heroFill: { height: '100%', borderRadius: 4, backgroundColor: '#FFFFFF' },
  heroMeta: { fontFamily: fonts.medium, fontSize: 12, marginTop: 4 },
  form: { gap: 10 },
  formTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  formActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  empty: { gap: 8, alignItems: 'flex-start' },
  emptyIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  section: { gap: 8 },
  budget: { gap: 8 },
  budgetHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  budgetText: { flex: 1, minWidth: 0, gap: 1 },
  budgetName: { fontFamily: fonts.bold, fontSize: 14.5 },
  budgetMeta: { fontFamily: fonts.regular, fontSize: 12.5 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontFamily: fonts.bold, fontSize: 12, fontVariant: ['tabular-nums'] },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  budgetFoot: { fontFamily: fonts.medium, fontSize: 12.5 },
});
