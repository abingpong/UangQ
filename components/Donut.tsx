import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../constants/type';

export interface Slice { label: string; value: number; color: string }

/** Ring chart with the total in its centre. The legend beside it carries every value, so colour is never the only key. */
export const Donut = memo(function Donut({ slices, center, caption, size = 132, stroke = 16 }: { slices: Slice[]; center: string; caption: string; size?: number; stroke?: number }) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const gap = slices.length > 1 ? 3 : 0;
  // A circle's stroke starts at 3 o'clock; shifting by a quarter starts the first slice at 12.
  let offset = 0;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.bgInput} strokeWidth={stroke} fill="none" />
          {total > 0 && slices.map((slice) => {
            const length = (slice.value / total) * circumference;
            const dash = Math.max(length - gap, 0.1);
            const node = (
              <Circle key={slice.label} cx={size / 2} cy={size / 2} r={r} stroke={slice.color} strokeWidth={stroke} fill="none"
                strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={circumference / 4 - offset} strokeLinecap="butt" />
            );
            offset += length;
            return node;
          })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.value, { color: colors.textPrimary }]}>{center}</Text>
        <Text style={[styles.caption, { color: colors.textSecondary }]}>{caption}</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  value: { fontFamily: fonts.display, fontSize: 15, fontVariant: ['tabular-nums'], letterSpacing: -0.3 },
  caption: { fontFamily: fonts.medium, fontSize: 11, marginTop: 1 },
});
