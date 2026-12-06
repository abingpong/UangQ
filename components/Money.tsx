import { useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius } from '../constants/type';

/**
 * Prints an amount: small "Rp" and a large numeral that shrinks to fit its line instead of
 * wrapping or clipping, on every platform.
 */
export function Nominal({ value, color, max = 38, min = 20, sign, style, label }: {
  value: string; color: string; max?: number; min?: number; sign?: '+' | '−'; style?: StyleProp<ViewStyle>; label?: string;
}) {
  const [width, setWidth] = useState(0);
  const characters = value.length + (sign ? 1 : 0);
  // Plus Jakarta tabular digits run ~0.62em wide; the "Rp" prefix takes ~0.75em of the numeral size.
  const fitted = width ? Math.max(min, Math.min(max, Math.floor(width / (characters * 0.64 + 0.8)))) : max;
  return (
    <View
      accessible
      accessibilityLabel={label ?? `${sign === '−' ? 'minus ' : ''}Rp ${value}`}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.nominalRow, style]}
    >
      <Text style={[styles.rp, { color, fontSize: Math.round(fitted * 0.5), marginTop: Math.round(fitted * 0.14) }]}>
        {sign ?? ''}Rp
      </Text>
      <Text numberOfLines={1} style={[styles.nominal, { color, fontSize: fitted, lineHeight: Math.round(fitted * 1.18) }]}>{value}</Text>
    </View>
  );
}

/** The signature indigo-violet card that carries the balance. Two soft rings sit in its corner. */
export function GradientCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.shadowWrap, { shadowColor: colors.gradient[1] }, style]}>
      <LinearGradient colors={colors.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.card}>
        <View style={styles.rings} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Svg width={220} height={220} viewBox="0 0 220 220">
            <Circle cx={150} cy={70} r={90} fill="#FFFFFF" opacity={0.07} />
            <Circle cx={190} cy={30} r={60} fill="#FFFFFF" opacity={0.08} />
          </Svg>
        </View>
        {children}
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  nominalRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, alignSelf: 'stretch' },
  rp: { fontFamily: fonts.bold },
  nominal: { fontFamily: fonts.display, letterSpacing: -0.8, fontVariant: ['tabular-nums'], flexShrink: 1 },
  shadowWrap: { borderRadius: radius.card + 4, shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  card: { borderRadius: radius.card + 4, overflow: 'hidden', padding: 20, gap: 4 },
  rings: { position: 'absolute', right: -40, top: -30, pointerEvents: 'none' },
});
