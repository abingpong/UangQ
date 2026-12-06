import type { ReactNode } from 'react';
import { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';
import { fonts, radius } from '../constants/type';
import { useTheme } from '../context/ThemeContext';
import { formatLiveRupiahInput } from '../lib/uxHelpers';
import { financeStyles } from './FinanceUI';

/** A labelled Rupiah amount field: "Rp" prefix, numeric keyboard, optional hint underneath. */
export function MoneyField({ label, hint, value, onChangeText, placeholder = '0', editable = true, large }: {
  label: string;
  hint?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  editable?: boolean;
  large?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={financeStyles.field}>
      <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>{label}</Text>
      <View style={[styles.moneyRow, { backgroundColor: colors.bgInput, borderColor: colors.surfaceBorderWidth >= 2 ? colors.surfaceBorder : colors.border, borderWidth: colors.surfaceBorderWidth >= 2 ? 2 : 1, borderStyle: colors.surfaceBorderStyle, borderRadius: colors.controlRadius }]}>
        <Text style={[styles.prefix, { color: colors.textSecondary, fontFamily: colors.fontBold }]}>Rp</Text>
        <TextInput
          accessibilityLabel={`${label} dalam Rupiah`}
          value={value}
          onChangeText={(text) => onChangeText(formatLiveRupiahInput(text))}
          keyboardType="numeric"
          maxLength={26}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          editable={editable}
          style={[styles.moneyInput, large && styles.moneyLarge, { color: colors.textPrimary, fontFamily: large ? colors.fontDisplay : colors.fontBold }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
      </View>
      {!!hint && <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>{hint}</Text>}
    </View>
  );
}

/** A labelled text field using the same look as the other forms. */
export function TextField({ label, hint, children, ...input }: { label: string; hint?: string; children?: ReactNode } & TextInputProps) {
  const { colors } = useTheme();
  return (
    <View style={financeStyles.field}>
      <Text style={[financeStyles.label, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        {...input}
        style={[
          financeStyles.input,
          {
            color: colors.textPrimary,
            backgroundColor: colors.bgInput,
            borderColor: colors.surfaceBorderWidth >= 2 ? colors.surfaceBorder : colors.border,
            borderWidth: colors.surfaceBorderWidth >= 2 ? 2 : 1,
            borderStyle: colors.surfaceBorderStyle,
            borderRadius: colors.controlRadius,
            fontFamily: colors.fontMedium,
          },
          Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
        ]}
      />
      {!!hint && <Text style={[financeStyles.muted, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>{hint}</Text>}
      {children}
    </View>
  );
}

/** Progress bar adapting cleanly across styles: diagonal ink-hatched pill for Hand-drawn, sleek bar for Klasik/Cartoon. */
export function ProgressBar({ ratio, color, height = 8 }: { ratio: number; color: string; height?: number }) {
  const { colors } = useTheme();
  const [barWidth, setBarWidth] = useState(0);
  const clamped = Math.max(0, Math.min(1, ratio));

  if (colors.sketchInk) {
    const h = Math.max(height, 10);
    const fillW = barWidth > 0 ? Math.max(clamped > 0 ? h : 0, Math.round(barWidth * clamped)) : 0;
    const hatchBg = color === colors.green ? '#99F6E4' : color === colors.red ? '#F9A8D4' : (colors.noteHighlight ?? '#FCE96A');
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(event) => {
          const w = Math.round(event.nativeEvent.layout.width);
          if (w > 0 && w !== barWidth) setBarWidth(w);
        }}
        style={{ height: h, borderRadius: h / 2, overflow: 'hidden' }}
      >
        {barWidth > 0 && (
          <Svg width={barWidth} height={h}>
            <Defs>
              <Pattern id="sketchHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
                <Rect width="7" height="7" fill={hatchBg} />
                <Line x1="0" y1="0" x2="0" y2="7" stroke={colors.ink} strokeWidth="1.6" />
              </Pattern>
            </Defs>
            <Rect
              x={0.8}
              y={0.8}
              width={barWidth - 1.6}
              height={h - 1.6}
              rx={(h - 1.6) / 2}
              fill={colors.bgInput}
              stroke={colors.ink}
              strokeWidth={1.5}
            />
            {fillW > 2 && (
              <Rect
                x={1.5}
                y={1.5}
                width={Math.max(0, fillW - 3)}
                height={h - 3}
                rx={(h - 3) / 2}
                fill="url(#sketchHatch)"
                stroke={colors.ink}
                strokeWidth={1.2}
              />
            )}
          </Svg>
        )}
      </View>
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: colors.bgInput,
        overflow: 'hidden',
      }}
    >
      <View
        style={{ width: `${clamped * 100}%`, height: '100%', borderRadius: height / 2, backgroundColor: color }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 13, minHeight: 44 },
  prefix: { fontFamily: fonts.bold, fontSize: 15 },
  moneyInput: { flex: 1, minWidth: 0, fontFamily: fonts.bold, fontSize: 16, paddingVertical: 8, fontVariant: ['tabular-nums'] },
  moneyLarge: { fontFamily: fonts.display, fontSize: 23, letterSpacing: -0.5 },
});
