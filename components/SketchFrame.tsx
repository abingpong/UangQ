import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/**
 * Hand-drawn wobbly ink border overlay sized automatically to its parent box.
 * Gives every Hand-drawn card an authentic slightly imperfect pen-drawn outline.
 */
export const SketchFrame = memo(function SketchFrame({
  color,
  strokeWidth = 1.75,
}: {
  color: string;
  strokeWidth?: number;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const pad = 1.5;
  const w = Math.max(0, size.w - pad * 2);
  const h = Math.max(0, size.h - pad * 2);

  // Subtle hand-sketched bow along all four edges so lines never look sterile/mechanical.
  const d = w > 12 && h > 12
    ? [
        `M ${pad + 4} ${pad + 1.5}`,
        `Q ${pad + w * 0.48} ${pad - 0.6} ${pad + w - 2} ${pad + 1}`,
        `Q ${pad + w + 0.8} ${pad + h * 0.52} ${pad + w - 1.5} ${pad + h - 2}`,
        `Q ${pad + w * 0.45} ${pad + h + 0.6} ${pad + 2} ${pad + h - 1.5}`,
        `Q ${pad - 0.6} ${pad + h * 0.48} ${pad + 4} ${pad + 1.5}`,
      ].join(' ')
    : '';

  return (
    <View
      pointerEvents="none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (Math.abs(width - size.w) > 1 || Math.abs(height - size.h) > 1) {
          setSize({ w: width, h: height });
        }
      }}
      style={StyleSheet.absoluteFill}
    >
      {d ? (
        <Svg width={size.w} height={size.h}>
          <Path d={d} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      ) : null}
    </View>
  );
});

/** Small hand-drawn wavy ink squiggle placed under section links (like "Kelola" or "Lihat semua"). */
export const SketchSquiggle = memo(function SketchSquiggle({ color }: { color: string }) {
  return (
    <Svg width={36} height={6} viewBox="0 0 36 6">
      <Path
        d="M1 3.5 Q 5.5 0.5, 10 3.2 T 19 3.2 T 28 3.2 T 35 2.8"
        stroke={color}
        strokeWidth={1.4}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
});

/** Organic dashed horizontal pen rule used inside the Hand-drawn balance card. */
export const SketchDivider = memo(function SketchDivider({ color }: { color: string }) {
  return (
    <View pointerEvents="none" style={styles.divider}>
      <Svg width="100%" height={4} viewBox="0 0 320 4" preserveAspectRatio="none">
        <Path
          d="M 2 2 Q 80 0.8, 160 2.2 T 318 1.8"
          stroke={color}
          strokeWidth={1.3}
          strokeDasharray="6 5"
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  divider: { width: '100%', height: 4, marginTop: 10 },
});
