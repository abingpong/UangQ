import { memo } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Banknote, ChevronRight, Landmark, Smartphone, TrendingUp, Wallet } from 'lucide-react-native';
import { resolveProvider } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../constants/type';
import { ProviderLogo } from './ProviderLogo';

const KIND_ICON: Record<string, LucideIcon> = { bank: Landmark, ewallet: Smartphone, cash: Banknote, investment: TrendingUp };

/** Wallet icon: brand logo when linked to a bank/e-wallet provider, or tinted icon otherwise. */
export const WalletBadge = memo(function WalletBadge({ type, color, providerCode, walletName, size = 44 }: {
  type?: string; color: string; providerCode?: string | null; walletName?: string; size?: number;
}) {
  const { colors } = useTheme();
  const provider = resolveProvider(providerCode, walletName);
  if (provider) {
    return <ProviderLogo code={provider.code} size={size} />;
  }
  const Icon = (type && KIND_ICON[type]) || Wallet;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2.6, alignItems: 'center', justifyContent: 'center', backgroundColor: color + (colors.dark ? '33' : '1A') }}
    >
      <Icon size={Math.round(size * 0.46)} color={colors.dark ? '#FFFFFF' : color} strokeWidth={2.1} />
    </View>
  );
});

/** One wallet as a list row: badge, name and kind, balance, optional share, chevron. */
export const WalletRow = memo(function WalletRow({ name, kind, type, providerCode, amount, subAmount, color, onPress, first, muted, trailing }: {
  name: string; kind: string; type?: string; providerCode?: string | null; amount: string; subAmount?: string; color: string; onPress?: () => void; first?: boolean; muted?: boolean; trailing?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${name}, ${kind}, saldo ${amount}${subAmount ? `, ${subAmount}` : ''}`}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }, pressed && { backgroundColor: colors.bgInput }, muted && { opacity: 0.6 }]}
    >
      <WalletBadge type={type} color={color} providerCode={providerCode} walletName={name} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.name, { color: colors.textPrimary }]}>{name}</Text>
        <Text numberOfLines={1} style={[styles.kind, { color: colors.textSecondary }]}>{kind}</Text>
      </View>
      <View style={styles.amountCol}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.amount, { color: colors.textPrimary }]}>{amount}</Text>
        {!!subAmount && <Text numberOfLines={1} style={[styles.subAmount, { color: colors.textSecondary }]}>{subAmount}</Text>}
      </View>
      {trailing ?? (onPress && <ChevronRight size={18} color={colors.textMuted} />)}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 68 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.semibold, fontSize: 15 },
  kind: { fontFamily: fonts.regular, fontSize: 12.5 },
  amountCol: { alignItems: 'flex-end', maxWidth: '45%', gap: 1 },
  amount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  subAmount: { fontFamily: fonts.semibold, fontSize: 11.5, fontVariant: ['tabular-nums'] },
});
