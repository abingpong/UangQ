import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { fonts } from '../constants/type';
import { useTheme } from '../context/ThemeContext';

export interface PieSlice {
  id?: string;
  label: string;
  value: number;
  color: string;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: r1(cx + r * Math.cos(rad)), y: r1(cy + r * Math.sin(rad)) };
}

function wedgePath(cx: number, cy: number, outerR: number, innerR: number, startAngle: number, endAngle: number): string {
  const sweep = endAngle - startAngle;
  const largeArc = sweep > 180 ? 1 : 0;
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);

  if (innerR <= 0) {
    return [
      `M${r1(cx)} ${r1(cy)}`,
      `L${p1.x} ${p1.y}`,
      `A${r1(outerR)} ${r1(outerR)} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
      'Z',
    ].join(' ');
  }

  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  return [
    `M${p1.x} ${p1.y}`,
    `A${r1(outerR)} ${r1(outerR)} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L${p3.x} ${p3.y}`,
    `A${r1(innerR)} ${r1(innerR)} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

/**
 * Crisp SVG Pie / Ring-Pie chart with optional interactive slice selection and centre callout.
 * `innerRadiusRatio = 0` draws a solid pie; `0.5..0.6` draws a ring-pie with centre space.
 */
export const PieChart = memo(function PieChart({
  slices,
  size = 140,
  innerRadiusRatio = 0,
  selectedIndex = null,
  onSelect,
  centerTitle,
  centerSubtitle,
}: {
  slices: readonly PieSlice[];
  size?: number;
  innerRadiusRatio?: number;
  selectedIndex?: number | null;
  onSelect?: (index: number) => void;
  centerTitle?: string;
  centerSubtitle?: string;
}) {
  const { colors } = useTheme();
  const pad = selectedIndex !== null ? 6 : 2;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - pad;
  const innerR = innerRadiusRatio > 0 ? outerR * Math.min(0.8, innerRadiusRatio) : 0;

  const { total, geometry } = useMemo(() => {
    const positive = slices.filter((item) => item.value > 0);
    const sum = positive.reduce((acc, item) => acc + item.value, 0);
    let cursor = 0;
    const segments = positive.map((slice, idx) => {
      const angle = sum > 0 ? (slice.value / sum) * 360 : 0;
      const startAngle = cursor;
      const endAngle = cursor + angle;
      cursor = endAngle;
      const midAngle = (startAngle + endAngle) / 2;
      const active = selectedIndex === idx;
      const shift = active ? polarToCartesian(0, 0, 4.5, midAngle) : { x: 0, y: 0 };
      return { slice, idx, startAngle, endAngle, angle, shift, active };
    });
    return { total: sum, geometry: segments };
  }, [slices, selectedIndex]);

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        {total <= 0 ? (
          innerR > 0 ? (
            <Circle
              cx={cx}
              cy={cy}
              r={(outerR + innerR) / 2}
              stroke={colors.bgInput}
              strokeWidth={outerR - innerR}
              fill="none"
            />
          ) : (
            <Circle cx={cx} cy={cy} r={outerR} fill={colors.bgInput} />
          )
        ) : geometry.length === 1 ? (
          innerR > 0 ? (
            <Circle
              cx={cx}
              cy={cy}
              r={(outerR + innerR) / 2}
              stroke={geometry[0].slice.color}
              strokeWidth={outerR - innerR}
              fill="none"
              onPress={onSelect ? () => onSelect(0) : undefined}
            />
          ) : (
            <Circle
              cx={cx}
              cy={cy}
              r={outerR}
              fill={geometry[0].slice.color}
              onPress={onSelect ? () => onSelect(0) : undefined}
            />
          )
        ) : (
          geometry.map(({ slice, idx, startAngle, endAngle, angle, shift }) => {
            if (angle < 0.2) return null;
            const d = wedgePath(cx, cy, outerR, innerR, startAngle, Math.min(endAngle, startAngle + 359.9));
            return (
              <G key={slice.id ?? slice.label} translateX={shift.x} translateY={shift.y}>
                <Path
                  d={d}
                  fill={slice.color}
                  stroke={colors.bgCard}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  onPress={onSelect ? () => onSelect(idx) : undefined}
                />
              </G>
            );
          })
        )}
      </Svg>

      {innerR > 0 && (centerTitle || centerSubtitle) && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { paddingHorizontal: Math.max(10, size * 0.2) }]}>
          {!!centerTitle && (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.centerTitle, { color: colors.textPrimary, fontSize: Math.max(12, Math.round(size * 0.115)) }]}
            >
              {centerTitle}
            </Text>
          )}
          {!!centerSubtitle && (
            <Text
              numberOfLines={1}
              style={[styles.centerSub, { color: colors.textSecondary, fontSize: Math.max(9.5, Math.round(size * 0.075)) }]}
            >
              {centerSubtitle}
            </Text>
          )}
        </View>
      )}

      {onSelect && total > 0 && (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {geometry.map(({ idx, startAngle, endAngle }) => {
            const mid = polarToCartesian(cx, cy, (outerR + innerR) / 2, (startAngle + endAngle) / 2);
            return (
              <Pressable
                key={`hit-${idx}`}
                accessibilityRole="button"
                accessibilityLabel={geometry[idx].slice.label}
                onPress={() => onSelect(idx)}
                style={[styles.hitDot, { left: mid.x - 14, top: mid.y - 14 }]}
              />
            );
          })}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  centerTitle: { fontFamily: fonts.display, fontVariant: ['tabular-nums'], letterSpacing: -0.3, textAlign: 'center' },
  centerSub: { fontFamily: fonts.medium, marginTop: 1, textAlign: 'center' },
  hitDot: { position: 'absolute', width: 28, height: 28, borderRadius: 14 },
});
