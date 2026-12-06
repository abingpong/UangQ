import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, Pattern, Rect } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';

const RULE_LINES = Array.from({ length: 42 }, (_, index) => 36 + index * 26);

/**
 * Full-bleed decorative wallpaper rendered behind transparent screen containers so
 * Hand-drawn Notebook and Cartoon styles carry distinct texture across every screen.
 */
export const ThemeBackdrop = memo(function ThemeBackdrop() {
  const { colors } = useTheme();
  if (!colors.hasBackdrop) return null;

  if (colors.style === 'handwritten') {
    const lineColor = colors.dark ? 'rgba(235, 226, 208, 0.10)' : 'rgba(150, 140, 122, 0.22)';
    const marginColor = colors.dark ? 'rgba(240, 139, 139, 0.20)' : 'rgba(218, 92, 92, 0.26)';
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgPrimary }]}>
        <Svg width="100%" height="100%" viewBox="0 0 400 1120" preserveAspectRatio="none">
          {RULE_LINES.map((y) => (
            <Line key={y} x1="0" y1={y} x2="400" y2={y} stroke={lineColor} strokeWidth="1" />
          ))}
          <Line x1="26" y1="0" x2="26" y2="1120" stroke={marginColor} strokeWidth="1.2" />
        </Svg>
      </View>
    );
  }

  // Cartoon Ben-Day comic halftone dot background + energetic corner accent ring matching custom color
  const dotColor = colors.dark ? 'rgba(167, 139, 250, 0.14)' : 'rgba(24, 24, 27, 0.075)';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgPrimary }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="cartoonDots" width="18" height="18" patternUnits="userSpaceOnUse">
            <Circle cx="5" cy="5" r="2" fill={dotColor} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#cartoonDots)" />
        <Circle cx="92%" cy="10%" r="54" stroke={colors.accent} strokeOpacity={0.2} strokeWidth="6" strokeDasharray="10 8" fill="none" />
      </Svg>
    </View>
  );
});
