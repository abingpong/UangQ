import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { randomUUID } from 'expo-crypto';
import { CalendarCheck, Pencil, Plus, Repeat, Trash2 } from 'lucide-react-native';
import { CategoryIcon } from '../components/CategoryIcon';
import DatePickerField from '../components/DatePickerField';
import { ActionButton, Card, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import { MoneyField, TextField } from '../components/FormBits';
import { Entrance } from '../components/RevealMotion';
import { WalletChoices } from '../components/WalletChoices';
import { fonts } from '../constants/type';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../context/CategoriesContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { parseDateKey } from '../lib/calendarGrid';
import { StaleDataError, fetchWallets, getCachedWallets } from '../lib/financeData';
import type { TransactionKind, Wallet } from '../lib/financeData';
import { notifySuccess, tapLight } from '../lib/haptics';
import { dueInfo } from '../lib/recurring';
import type { DueTone, Frequency } from '../lib/recurring';
import { createRecurring, deleteRecurring, fetchRecurring, logRecurringNow, updateRecurring } from '../lib/toolsData';
import type { RecurringItem } from '../lib/toolsData';
import { localDateKey, parseRupiah } from '../lib/transactionInput';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Recurring'>;

export default function RecurringScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { colors, formatNumber } = useTheme();
  const { locale, t } = useLanguage();
  const { showToast } = useToast();
  const { expense: expenseCategories, income: incomeCategories } = useCategories();
  const userId = user?.id;

  const [items, setItems] = useState<RecurringItem[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>(() => getCachedWallets(userId) ?? []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RecurringItem | null>(null);

  const [type, setType] = useState<TransactionKind>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [category, setCategory] = useState('');
  const [accountId, setAccountId] = useState('');
  const [nextDue, setNextDue] = useState(() => localDateKey(new Date()));

  const [saving, setSaving] = useState(false);
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecurringItem | null>(null);
  const busy = useRef(false);
  const nowMs = Date.now();

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
    [locale],
  );

  const load = useCallback(async (signal?: AbortSignal, force = false) => {
    if (!userId) return;
    try {
      const [list, walletData] = await Promise.all([
        fetchRecurring(userId),
        fetchWallets(userId, signal, { force }),
      ]);
      if (signal?.aborted) return;
      setItems(list);
      setWallets(walletData);
      const firstActive = walletData.find((w) => !w.archived_at)?.id ?? '';
      setAccountId((prev) => prev || firstActive);
      setError('');
    } catch {
      if (!signal?.aborted) setError(t('recurring_errorLoad'));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [userId, t]);

  useFocusEffect(useCallback(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]));

  const activeWallets = useMemo(() => wallets.filter((w) => !w.archived_at), [wallets]);
  const categories = type === 'expense' ? expenseCategories : incomeCategories;
  const walletNameMap = useMemo(() => new Map(wallets.map((w) => [w.id, w.name])), [wallets]);

  function openForm() {
    setError('');
    setEditingItem(null);
    setType('expense');
    setTitle('');
    setAmount('');
    setFrequency('monthly');
    setCategory(expenseCategories[0] ?? '');
    setAccountId(activeWallets[0]?.id ?? '');
    setNextDue(localDateKey(new Date()));
    setFormOpen(true);
  }

  function startEdit(item: RecurringItem) {
    tapLight();
    setError('');
    setEditingItem(item);
    setType(item.type);
    setTitle(item.title);
    setAmount(formatNumber(item.amount));
    setFrequency(item.frequency);
    setCategory(item.category);
    setAccountId(item.accountId);
    setNextDue(localDateKey(new Date(item.nextDue)));
    setFormOpen(true);
  }

  async function save() {
    if (!userId || busy.current) return;
    const cleanTitle = title.replace(/\s+/g, ' ').trim();
    const parsedAmount = parseRupiah(amount);
    const chosenCategory = categories.includes(category) ? category : (categories[0] ?? '');
    const parsedDate = parseDateKey(nextDue);

    if (!cleanTitle) return setError(t('recurring_errorName'));
    if (parsedAmount === null) return setError(t('recurring_errorAmount'));
    if (!chosenCategory) return setError(t('recurring_errorCategory'));
    if (!accountId || !activeWallets.some((w) => w.id === accountId)) return setError(t('recurring_errorWallet'));
    if (!parsedDate) return setError(t('recurring_errorDate'));

    let id = editingItem?.id ?? '';
    if (!id) {
      try {
        id = randomUUID();
      } catch {
        return setError(t('recurring_errorSave'));
      }
    }

    busy.current = true;
    setSaving(true);
    setError('');
    try {
      const payload = {
        title: cleanTitle.slice(0, 60),
        type,
        amount: parsedAmount,
        category: chosenCategory,
        accountId,
        frequency,
        nextDue: new Date(parsedDate.year, parsedDate.month, parsedDate.day, 9, 0, 0),
      };
      if (editingItem) {
        await updateRecurring(userId, editingItem.id, payload);
      } else {
        await createRecurring(userId, { id, ...payload });
      }
      notifySuccess();
      setEditingItem(null);
      setFormOpen(false);
      showToast(t('recurring_save'));
      await load();
    } catch {
      setError(t('recurring_errorSave'));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function handleLogNow(item: RecurringItem) {
    if (!userId || busy.current) return;
    busy.current = true;
    setLoggingId(item.id);
    setError('');
    try {
      const nextMs = await logRecurringNow(userId, item);
      showToast(t('recurring_logged', { name: item.title, date: dateFormat.format(new Date(nextMs)) }));
      await load(undefined, true);
    } catch (reason) {
      if (reason instanceof StaleDataError) {
        setError(reason.message);
      } else {
        setError(t('recurring_errorLog'));
      }
    } finally {
      busy.current = false;
      setLoggingId(null);
    }
  }

  async function remove() {
    if (!userId || !deleteTarget || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await deleteRecurring(userId, deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch {
      setDeleteTarget(null);
      setError(t('recurring_errorSave'));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const toneColor = (tone: DueTone) => (tone === 'overdue' ? colors.red : tone === 'today' || tone === 'soon' ? colors.warning : colors.green);

  function dueLabel(item: RecurringItem): { text: string; tone: DueTone } {
    const dueMs = new Date(item.nextDue).getTime();
    if (!Number.isFinite(dueMs)) return { text: '—', tone: 'later' };
    const info = dueInfo(dueMs, nowMs);
    if (info.tone === 'overdue') return { text: t('recurring_dueOverdue', { n: Math.abs(info.days) }), tone: 'overdue' };
    if (info.tone === 'today') return { text: t('recurring_dueToday'), tone: 'today' };
    if (info.tone === 'soon') return { text: t('recurring_dueIn', { n: info.days }), tone: 'soon' };
    return { text: dateFormat.format(new Date(dueMs)), tone: 'later' };
  }

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader
        title={t('recurring_title')}
        onBack={() => navigation.goBack()}
        action={
          <ActionButton
            size="sm"
            label={formOpen ? t('common_close') : t('common_add')}
            variant="secondary"
            onPress={() => (formOpen ? setFormOpen(false) : openForm())}
            disabled={saving || !!loggingId}
          />
        }
      />
      <KeyboardAvoidingView style={financeStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}>
      <ScrollView
        contentContainerStyle={financeStyles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={loading && items.length > 0} onRefresh={() => void load(undefined, true)} tintColor={colors.accent} colors={[colors.accent]} />}
      >
        {!!error && <InlineNotice message={error} onRetry={() => void load()} />}
        {loading && <ActivityIndicator color={colors.accent} />}

        {formOpen && (
          <Card style={styles.form}>
            <Text accessibilityRole="header" style={[styles.formTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{editingItem ? t('recurring_editTitle') : t('recurring_new')}</Text>
            <View style={financeStyles.choices}>
              <Choice
                label={t('common_expense')}
                selected={type === 'expense'}
                disabled={saving}
                onPress={() => { setType('expense'); setCategory(expenseCategories[0] ?? ''); }}
              />
              <Choice
                label={t('common_income')}
                selected={type === 'income'}
                disabled={saving}
                onPress={() => { setType('income'); setCategory(incomeCategories[0] ?? ''); }}
              />
            </View>
            <TextField
              label={t('recurring_name')}
              value={title}
              onChangeText={(value) => { setTitle(value); setError(''); }}
              placeholder={t('recurring_namePlaceholder')}
              maxLength={80}
              editable={!saving}
            />
            <MoneyField
              label={t('recurring_amount')}
              value={amount}
              onChangeText={(value) => { setAmount(value); setError(''); }}
              large
              editable={!saving}
            />
            <View style={financeStyles.field}>
              <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>{t('recurring_frequency')}</Text>
              <View style={financeStyles.choices}>
                <Choice label={t('recurring_monthly')} selected={frequency === 'monthly'} disabled={saving} onPress={() => setFrequency('monthly')} />
                <Choice label={t('recurring_weekly')} selected={frequency === 'weekly'} disabled={saving} onPress={() => setFrequency('weekly')} />
              </View>
            </View>
            <View style={financeStyles.field}>
              <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>{t('recurring_category')}</Text>
              <View style={financeStyles.choices}>
                {categories.map((cat) => (
                  <Choice key={cat} label={cat} selected={category === cat} disabled={saving} onPress={() => setCategory(cat)} />
                ))}
              </View>
            </View>
            <View style={financeStyles.field}>
              <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>{t('recurring_wallet')}</Text>
              {activeWallets.length ? (
                <WalletChoices wallets={activeWallets} allWallets={wallets} selectedId={accountId} disabled={saving} onSelect={setAccountId} />
              ) : (
                <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{t('recurring_errorWallet')}</Text>
              )}
            </View>
            <DatePickerField
              label={t('recurring_nextDue')}
              value={nextDue}
              onChange={(date) => { setNextDue(date); setError(''); }}
              disabled={saving}
            />
            <View style={styles.formActions}>
              <ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={() => setFormOpen(false)} disabled={saving} />
              <ActionButton size="sm" label={saving ? t('common_saving') : t('recurring_save')} onPress={save} disabled={saving} />
            </View>
          </Card>
        )}

        {!loading && items.length === 0 && !formOpen && (
          <Card style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.accentSoft }]}>
              <Repeat size={24} color={colors.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{t('recurring_empty')}</Text>
            <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>{t('recurring_emptyHint')}</Text>
            <ActionButton label={t('recurring_new')} onPress={openForm} icon={<Plus size={17} color={colors.onAccent} />} />
          </Card>
        )}

        {items.map((item, idx) => {
          const status = dueLabel(item);
          const tint = toneColor(status.tone);
          const walletName = walletNameMap.get(item.accountId);
          const freqLabel = item.frequency === 'weekly' ? t('recurring_everyWeek') : t('recurring_everyMonth');
          const meta = [freqLabel, walletName].filter(Boolean).join(' · ');
          const isLogging = loggingId === item.id;
          return (
            <Entrance key={item.id} delay={Math.min(idx, 6) * 45} distance={10} duration={320} playKey={userId}>
              <Card style={styles.card}>
                <View style={styles.head}>
                  <CategoryIcon name={item.category} type={item.type} size={40} />
                  <View style={styles.textCol}>
                    <Text numberOfLines={1} style={[styles.itemTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{item.title}</Text>
                    <Text numberOfLines={1} style={[styles.itemMeta, { color: colors.textSecondary }]}>{meta}</Text>
                  </View>
                  <Text style={[styles.amount, { color: item.type === 'income' ? colors.green : colors.red, fontFamily: colors.fontBold }]}>
                    {item.type === 'income' ? '+' : '−'}Rp{formatNumber(item.amount)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('recurring_edit')} ${item.title}`}
                    onPress={() => startEdit(item)}
                    disabled={saving || !!loggingId}
                    hitSlop={8}
                    style={styles.iconBtn}
                  >
                    <Pencil size={15} color={colors.textMuted} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${t('common_delete')} ${item.title}`}
                    onPress={() => setDeleteTarget(item)}
                    disabled={saving || !!loggingId}
                    hitSlop={8}
                    style={styles.iconBtn}
                  >
                    <Trash2 size={16} color={colors.textMuted} />
                  </Pressable>
                </View>
                <View style={styles.footRow}>
                  <View style={[styles.badge, { backgroundColor: tint + '1F' }]}>
                    <Text style={[styles.badgeText, { color: tint, fontFamily: colors.fontSemibold }]}>{status.text}</Text>
                  </View>
                  <ActionButton
                    size="sm"
                    label={isLogging ? t('common_saving') : t('recurring_logNow')}
                    variant="secondary"
                    disabled={saving || !!loggingId}
                    onPress={() => void handleLogNow(item)}
                    icon={<CalendarCheck size={15} color={colors.accent} />}
                  />
                </View>
              </Card>
            </Entrance>
          );
        })}
      </ScrollView>
      </KeyboardAvoidingView>

      {deleteTarget && (
        <ConfirmDialog
          title={t('recurring_deleteTitle')}
          message={t('recurring_deleteMsg', { name: deleteTarget.title })}
          action={t('recurring_deleteAction')}
          busy={saving}
          onConfirm={remove}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  formTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  formActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  empty: { gap: 8, alignItems: 'flex-start' },
  emptyIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  card: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  textCol: { flex: 1, minWidth: 0, gap: 1 },
  itemTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  itemMeta: { fontFamily: fonts.regular, fontSize: 12.5 },
  amount: { fontFamily: fonts.bold, fontSize: 14, fontVariant: ['tabular-nums'] },
  iconBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontSize: 12 },
});
