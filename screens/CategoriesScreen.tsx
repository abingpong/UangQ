import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Plus, Trash2 } from 'lucide-react-native';
import { CUSTOM_ICONS, CategoryIcon } from '../components/CategoryIcon';
import { ActionButton, Card, ConfirmDialog, InlineNotice, ScreenHeader, SectionTitle, financeStyles } from '../components/FinanceUI';
import { TextField } from '../components/FormBits';
import { Entrance } from '../components/RevealMotion';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../constants/theme';
import { fonts } from '../constants/type';
import { useCategories } from '../context/CategoriesContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { CATEGORY_ICON_KEYS, CATEGORY_NAME_MAX, cleanCategoryName, colorForCategory, validateCategoryName } from '../lib/moneyTools';
import type { TransactionKind } from '../lib/financeData';
import type { CustomCategory } from '../lib/toolsData';
import type { HomeStackParamList } from '../navigation/MainTabNavigator';

type Props = NativeStackScreenProps<HomeStackParamList, 'Categories'>;

export default function CategoriesScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { custom, expense, income, add, remove } = useCategories();
  const [formOpen, setFormOpen] = useState(false);
  const [type, setType] = useState<TransactionKind>('expense');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<string>('tag');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CustomCategory | null>(null);
  const busy = useRef(false);

  const preview = cleanCategoryName(name);
  const previewColor = colorForCategory(preview || 'Kategori');
  const PreviewIcon = CUSTOM_ICONS[icon] ?? CUSTOM_ICONS.tag;

  async function save() {
    if (busy.current) return;
    const clean = cleanCategoryName(name);
    // Names are unique across both types so a category never looks ambiguous in reports.
    const problem = validateCategoryName(clean, [...expense, ...income]);
    if (problem) return setError(problem);
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await add(clean, type, icon);
      setName('');
      setFormOpen(false);
    } catch {
      setError('Kategori gagal disimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!deleteTarget || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await remove(deleteTarget.id);
      setDeleteTarget(null);
    } catch {
      setDeleteTarget(null);
      setError('Kategori gagal dihapus. Coba lagi.');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const grid = (names: string[], kind: TransactionKind, removable: boolean) => (
    <View style={styles.grid}>
      {names.map((item) => {
        const own = custom.find((entry) => entry.name === item && entry.type === kind);
        return (
          <View key={item} style={[styles.chip, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
            <CategoryIcon name={item} type={kind} size={30} />
            <Text numberOfLines={1} style={[styles.chipText, { color: colors.textPrimary }]}>{item}</Text>
            {removable && own && (
              <Pressable accessibilityRole="button" accessibilityLabel={`Hapus kategori ${item}`} onPress={() => setDeleteTarget(own)} hitSlop={8} style={styles.chipTrash}>
                <Trash2 size={14} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );

  const customExpense = custom.filter((item) => item.type === 'expense');
  const customIncome = custom.filter((item) => item.type === 'income');
  const builtInExpense = EXPENSE_CATEGORIES.map((item) => item.name);
  const builtInIncome = INCOME_CATEGORIES.map((item) => item.name);

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgScreen }]}>
      <ScreenHeader title={t('categories_title')} onBack={() => navigation.goBack()} action={<ActionButton size="sm" label={formOpen ? t('common_close') : t('common_add')} variant="secondary" onPress={() => { setError(''); setFormOpen(!formOpen); }} disabled={saving} />} />
      <ScrollView contentContainerStyle={financeStyles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
        {!!error && <InlineNotice message={error} />}

        {formOpen && (
          <Entrance distance={12} duration={300}>
            <Card style={styles.form}>
              <Text accessibilityRole="header" style={[styles.formTitle, { color: colors.textPrimary }]}>Kategori baru</Text>
              <View style={[styles.segment, { backgroundColor: colors.bgInput }]} accessibilityRole="radiogroup">
                {(['expense', 'income'] as const).map((value) => (
                  <Pressable key={value} accessibilityRole="radio" accessibilityState={{ selected: type === value }} onPress={() => setType(value)} style={[styles.segmentItem, type === value && { backgroundColor: value === 'expense' ? colors.red : colors.green }]}>
                    <Text style={[styles.segmentText, { color: type === value ? (colors.dark ? '#170A12' : '#FFFFFF') : colors.textSecondary }]}>{value === 'expense' ? 'Pengeluaran' : 'Pemasukan'}</Text>
                  </Pressable>
                ))}
              </View>
              <TextField label="Nama kategori" value={name} onChangeText={(value) => { setName(value); setError(''); }} placeholder="Kopi, hobi, hewan peliharaan…" maxLength={CATEGORY_NAME_MAX} editable={!saving} hint={`${preview.length}/${CATEGORY_NAME_MAX} huruf`} />
              <View style={financeStyles.field}>
                <Text style={[financeStyles.label, { color: colors.textPrimary }]}>Ikon</Text>
                <View style={styles.iconGrid}>
                  {CATEGORY_ICON_KEYS.map((key) => {
                    const Icon = CUSTOM_ICONS[key];
                    const selected = icon === key;
                    return (
                      <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Ikon ${key}`} accessibilityState={{ selected }} onPress={() => setIcon(key)} style={[styles.iconCell, { backgroundColor: selected ? previewColor + '26' : colors.bgInput, borderColor: selected ? previewColor : 'transparent' }]}>
                        <Icon size={20} color={selected ? previewColor : colors.textSecondary} />
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.previewBox, { backgroundColor: colors.bgInput }]}>
                <View style={[styles.previewIcon, { backgroundColor: previewColor + '26' }]}><PreviewIcon size={20} color={previewColor} /></View>
                <Text numberOfLines={1} style={[styles.previewText, { color: colors.textPrimary }]}>{preview || 'Pratinjau kategori'}</Text>
              </View>
              <View style={styles.actions}>
                <ActionButton size="sm" label="Batal" variant="secondary" onPress={() => setFormOpen(false)} disabled={saving} />
                <ActionButton size="sm" label={saving ? 'Menyimpan…' : 'Simpan kategori'} onPress={save} disabled={saving} icon={<Plus size={16} color={colors.onAccent} />} />
              </View>
            </Card>
          </Entrance>
        )}

        <View style={styles.section}>
          <SectionTitle title={`Pengeluaran buatan Anda (${customExpense.length})`} />
          {customExpense.length ? grid(customExpense.map((item) => item.name), 'expense', true) : <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Belum ada. Ketuk Tambah untuk membuat kategori pengeluaran sendiri.</Text>}
        </View>
        <View style={styles.section}>
          <SectionTitle title={`Pemasukan buatan Anda (${customIncome.length})`} />
          {customIncome.length ? grid(customIncome.map((item) => item.name), 'income', true) : <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Belum ada.</Text>}
        </View>
        <View style={styles.section}>
          <SectionTitle title="Bawaan UangQ" />
          <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Pengeluaran</Text>
          {grid(builtInExpense, 'expense', false)}
          <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>Pemasukan</Text>
          {grid(builtInIncome, 'income', false)}
        </View>
      </ScrollView>
      {deleteTarget && <ConfirmDialog title="Hapus kategori?" message={`Kategori ${deleteTarget.name} tidak lagi ditawarkan untuk transaksi baru. Transaksi lama dengan kategori ini tetap tersimpan.`} action="Hapus kategori" busy={saving} onConfirm={confirmRemove} onCancel={() => setDeleteTarget(null)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  formTitle: { fontFamily: fonts.bold, fontSize: 15.5 },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 3 },
  segmentItem: { flex: 1, minHeight: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontFamily: fonts.bold, fontSize: 13.5 },
  iconGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  iconCell: { width: 40, height: 40, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  previewBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12 },
  previewIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  previewText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14.5 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
  section: { gap: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, maxWidth: '100%' },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, flexShrink: 1 },
  chipTrash: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
});
