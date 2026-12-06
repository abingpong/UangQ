import { useDeferredValue, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Globe, Search, X } from 'lucide-react-native';
import { BANK_PROVIDERS, EWALLET_PROVIDERS, filterProviders, findProvider } from '../constants/theme';
import type { ProviderOption, ProviderRegion } from '../constants/theme';
import { fonts, radius } from '../constants/type';
import { useTheme } from '../context/ThemeContext';
import { Choice, financeStyles } from './FinanceUI';
import { ProviderLogo } from './ProviderLogo';

const INITIAL_LIMIT = 10;

const REGIONS: { value: ProviderRegion | 'all'; label: string }[] = [
  { value: 'id', label: 'Indonesia' },
  { value: 'intl', label: 'Internasional' },
  { value: 'all', label: 'Semua' },
];

function chipLabel(option: ProviderOption): string {
  if (option.region !== 'intl' || !option.country || option.country === 'Global') return option.name;
  if (option.name.toLowerCase().includes(option.country.toLowerCase())) return option.name;
  return `${option.name} · ${option.country}`;
}

export default function ProviderPicker({ kind, selectedCode, disabled, onSelect }: {
  kind: 'bank' | 'ewallet';
  selectedCode: string;
  disabled?: boolean;
  onSelect: (option: ProviderOption | null) => void;
}) {
  const { colors } = useTheme();
  const [region, setRegion] = useState<ProviderRegion | 'all'>(() => findProvider(selectedCode)?.region ?? 'id');
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [expanded, setExpanded] = useState(false);

  const source = kind === 'bank' ? BANK_PROVIDERS : EWALLET_PROVIDERS;
  const matches = useMemo(() => filterProviders(source, region, deferredQuery), [source, region, deferredQuery]);
  const searching = deferredQuery.trim().length > 0;
  const visible = searching || expanded ? matches : matches.slice(0, INITIAL_LIMIT);
  const hiddenCount = !searching && !expanded ? Math.max(0, matches.length - visible.length) : 0;

  const selected = selectedCode ? findProvider(selectedCode) : undefined;
  const showPinnedSelection = Boolean(selected && !visible.some((item) => item.code === selected.code));

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={[financeStyles.label, { color: colors.textPrimary }]}>Penyedia (opsional)</Text>
        <View style={styles.regionHint}>
          <Globe size={13} color={colors.textMuted} />
          <Text style={[styles.hintText, { color: colors.textMuted }]}>Indonesia & luar negeri</Text>
        </View>
      </View>

      <View style={[styles.segment, { backgroundColor: colors.bgInput }]} accessibilityRole="radiogroup">
        {REGIONS.map((item) => {
          const active = region === item.value;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, disabled: !!disabled }}
              disabled={disabled}
              onPress={() => { setRegion(item.value); setExpanded(false); }}
              style={[styles.segmentItem, active && { backgroundColor: colors.accent }]}
            >
              <Text style={[styles.segmentText, { color: active ? colors.onAccent : colors.textSecondary }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.search, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
        <Search size={17} color={colors.textMuted} />
        <TextInput
          accessibilityLabel={kind === 'bank' ? 'Cari nama bank' : 'Cari nama e-wallet'}
          placeholder={kind === 'bank' ? 'Cari bank, mis. BCA, Wise, DBS…' : 'Cari e-wallet, mis. GoPay, PayPal…'}
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          editable={!disabled}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={60}
          style={[styles.searchInput, { color: colors.textPrimary }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
        {!!query && (
          <Pressable accessibilityRole="button" accessibilityLabel="Hapus pencarian penyedia" onPress={() => setQuery('')} hitSlop={8}>
            <X size={17} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      <View style={financeStyles.choices}>
        {showPinnedSelection && selected && (
          <Choice
            key={`selected-${selected.code}`}
            label={chipLabel(selected)}
            leading={<ProviderLogo code={selected.code} size={24} />}
            selected
            disabled={disabled}
            onPress={() => onSelect(null)}
          />
        )}
        {visible.map((option) => {
          const active = selectedCode === option.code;
          return (
            <Choice
              key={option.code}
              label={chipLabel(option)}
              leading={<ProviderLogo code={option.code} size={24} />}
              selected={active}
              disabled={disabled}
              onPress={() => onSelect(active ? null : option)}
            />
          );
        })}
      </View>

      {matches.length === 0 && (
        <Text style={[financeStyles.muted, { color: colors.textSecondary }]}>
          Tidak ditemukan. Anda tetap bisa menulis nama dompet sendiri di bawah.
        </Text>
      )}

      {!searching && matches.length > INITIAL_LIMIT && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setExpanded(!expanded)}
          disabled={disabled}
          hitSlop={6}
          style={styles.toggle}
        >
          <Text style={[styles.toggleText, { color: colors.accent }]}>
            {hiddenCount > 0 ? `Lihat semua (${matches.length})` : 'Ringkas daftar'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 9 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  regionHint: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hintText: { fontFamily: fonts.medium, fontSize: 12 },
  segment: { flexDirection: 'row', borderRadius: radius.chip, padding: 3 },
  segmentItem: { flex: 1, minHeight: 38, borderRadius: radius.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentText: { fontFamily: fonts.bold, fontSize: 12.5 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 12, minHeight: 46 },
  searchInput: { flex: 1, fontFamily: fonts.medium, fontSize: 14.5, paddingVertical: 10 },
  toggle: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' },
  toggleText: { fontFamily: fonts.semibold, fontSize: 13.5 },
});
