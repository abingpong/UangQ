import { memo, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius } from '../constants/type';
import { surfaceWebStyle } from './FinanceUI';
import { ScrambleText, useReduceMotion } from './RevealMotion';
import { SketchFrame } from './SketchFrame';

const NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Prints an amount: small "Rp" and a large numeral that shrinks to fit its line instead of
 * wrapping or clipping, on every platform.
 */
export function Nominal({
  value,
  color,
  max = 32,
  min = 18,
  sign,
  style,
  label,
  scramble = false,
  scrambleKey,
  scrambleDuration = 880,
  scrambleDelay = 120,
  highlight = false,
}: {
  value: string;
  color: string;
  max?: number;
  min?: number;
  sign?: '+' | '−';
  style?: StyleProp<ViewStyle>;
  label?: string;
  scramble?: boolean;
  scrambleKey?: string | number;
  scrambleDuration?: number;
  scrambleDelay?: number;
  highlight?: boolean;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const characters = value.length + (sign ? 1 : 0);
  // Plus Jakarta tabular digits run ~0.62em wide; the "Rp" prefix takes ~0.75em of the numeral size.
  const fitted = width ? Math.max(min, Math.min(max, Math.floor(width / (characters * 0.64 + 0.8)))) : max;
  const textStyle = [styles.nominal, { color, fontFamily: colors.fontDisplay, fontSize: fitted, lineHeight: Math.round(fitted * 1.18) }];
  const showHighlight = highlight && !!colors.noteHighlight;

  return (
    <View
      accessible
      accessibilityLabel={label ?? `${sign === '−' ? 'minus ' : ''}Rp ${value}`}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.nominalRow, style]}
    >
      <Text style={[styles.rp, { color, fontFamily: colors.fontBold, fontSize: Math.round(fitted * 0.5), marginTop: Math.round(fitted * 0.14) }]}>
        {sign ?? ''}Rp
      </Text>
      <View style={styles.nominalValWrap}>
        {showHighlight && (
          <View
            pointerEvents="none"
            style={[
              styles.highlighter,
              {
                backgroundColor: colors.noteHighlight!,
                bottom: Math.round(fitted * 0.08),
                height: Math.round(fitted * 0.44),
              },
            ]}
          />
        )}
        {scramble ? (
          <ScrambleText
            text={value}
            active
            triggerKey={scrambleKey}
            duration={scrambleDuration}
            delay={scrambleDelay}
            numberOfLines={1}
            style={textStyle}
          />
        ) : (
          <Text numberOfLines={1} style={textStyle}>{value}</Text>
        )}
      </View>
    </View>
  );
}

const CardWaveBackdrop = memo(function CardWaveBackdrop({
  animated,
  waveKey,
  width,
  height,
}: {
  animated: boolean;
  waveKey?: string | number;
  width: number;
  height: number;
}) {
  const reduceMotion = useReduceMotion();
  const shouldAnimate = animated && !reduceMotion && width > 0;
  const waveA = useRef(new Animated.Value(0)).current;
  const waveB = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!shouldAnimate) {
      waveA.setValue(0);
      waveB.setValue(0);
      return;
    }

    const loopA = Animated.loop(
      Animated.sequence([
        Animated.timing(waveA, { toValue: 1, duration: 2800, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(waveA, { toValue: 0, duration: 2800, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
      ]),
    );
    const loopB = Animated.loop(
      Animated.sequence([
        Animated.timing(waveB, { toValue: 1, duration: 3600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(waveB, { toValue: 0, duration: 3600, easing: Easing.inOut(Easing.sin), useNativeDriver: NATIVE_DRIVER }),
      ]),
    );

    loopA.start();
    loopB.start();
    return () => {
      loopA.stop();
      loopB.stop();
    };
  }, [shouldAnimate, waveA, waveB]);

  useEffect(() => {
    if (!shouldAnimate) {
      sweep.setValue(1);
      return;
    }

    let cancelled = false;
    let ambientLoop: Animated.CompositeAnimation | null = null;
    sweep.setValue(0);

    const entranceSweep = Animated.timing(sweep, {
      toValue: 1,
      duration: 1150,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: NATIVE_DRIVER,
    });

    entranceSweep.start(({ finished }) => {
      if (cancelled || !finished) return;
      ambientLoop = Animated.loop(
        Animated.sequence([
          Animated.delay(4200),
          Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: NATIVE_DRIVER }),
          Animated.timing(sweep, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: NATIVE_DRIVER }),
        ]),
      );
      ambientLoop.start();
    });

    return () => {
      cancelled = true;
      entranceSweep.stop();
      ambientLoop?.stop();
    };
  }, [shouldAnimate, waveKey, sweep]);

  const W = width || 360;
  const H = height || 180;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {/* Layer 1a: Lower-left to upper-right sweeping organic wave */}
      <Animated.View
        style={[
          styles.waveLayer,
          shouldAnimate && {
            transform: [
              { translateX: waveA.interpolate({ inputRange: [0, 1], outputRange: [-14, 14] }) },
              { translateY: waveA.interpolate({ inputRange: [0, 1], outputRange: [8, -8] }) },
              { scale: waveA.interpolate({ inputRange: [0, 1], outputRange: [1, 1.04] }) },
            ],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 220" preserveAspectRatio="none">
          <Path
            d="M-30 190 C70 155, 130 95, 225 110 C310 124, 355 55, 430 22 L430 245 L-30 245 Z"
            fill="#FFFFFF"
            opacity={0.08}
          />
        </Svg>
      </Animated.View>

      {/* Layer 1b: Counter-phase diagonal wave crest */}
      <Animated.View
        style={[
          styles.waveLayer,
          shouldAnimate && {
            transform: [
              { translateX: waveB.interpolate({ inputRange: [0, 1], outputRange: [14, -14] }) },
              { translateY: waveB.interpolate({ inputRange: [0, 1], outputRange: [-6, 8] }) },
              { scale: waveB.interpolate({ inputRange: [0, 1], outputRange: [1.03, 1] }) },
            ],
          },
        ]}
      >
        <Svg width="100%" height="100%" viewBox="0 0 400 220" preserveAspectRatio="none">
          <Path
            d="M-30 140 C85 105, 165 155, 260 92 C330 46, 375 72, 430 -10 L430 245 L-30 245 Z"
            fill="#DDD6FE"
            opacity={0.09}
          />
        </Svg>
      </Animated.View>

      {/* Brand corner rings subtly anchored in the top-right */}
      <View style={styles.rings}>
        <Svg width={210} height={210} viewBox="0 0 210 210">
          <Circle cx={148} cy={62} r={84} fill="#FFFFFF" opacity={0.055} />
          <Circle cx={182} cy={26} r={54} fill="#FFFFFF" opacity={0.065} />
        </Svg>
      </View>

      {/* Layer 2: Corner-to-corner sweeping wave light crest */}
      {width > 0 && (
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            top: -Math.round(H * 0.6),
            width: Math.round(W * 0.72),
            height: Math.round(H * 2.2),
            transform: [
              { translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-W * 0.85, W * 1.25] }) },
              { translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [-H * 0.18, H * 0.18] }) },
              { rotate: '-24deg' },
            ],
          }}
        >
          <LinearGradient
            colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.22)', 'rgba(216,180,254,0.20)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0.45 }}
            style={styles.sweepFill}
          />
        </Animated.View>
      )}
    </View>
  );
});

/** The signature indigo-violet card that carries the balance, with animated corner-to-corner waves. */
export function GradientCard({
  children,
  style,
  animated = true,
  waveKey,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  animated?: boolean;
  waveKey?: string | number;
}) {
  const { colors } = useTheme();
  const [cardSize, setCardSize] = useState({ width: 0, height: 0 });
  const cardRadius = colors.sketchInk ? colors.cardRadius : colors.cardRadius + 4;
  const hardWebShadow = Platform.OS === 'web' && colors.hardShadow
    ? ({ boxShadow: `${colors.hardShadow.offset}px ${colors.hardShadow.offset}px 0px ${colors.hardShadow.color}` } as unknown as ViewStyle)
    : null;

  if (colors.sketchInk) {
    const sketchBody = (
      <View
        style={[
          styles.card,
          { backgroundColor: colors.bgCard, borderRadius: cardRadius },
        ]}
      >
        {children}
        <SketchFrame color={colors.surfaceBorder} strokeWidth={colors.surfaceBorderWidth} />
      </View>
    );

    if (Platform.OS !== 'web' && colors.hardShadow) {
      const { offset, color } = colors.hardShadow;
      return (
        <View style={[styles.shadowWrap, { borderRadius: cardRadius, shadowOpacity: 0, elevation: 0 }, style]}>
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: color, borderRadius: cardRadius, transform: [{ translateX: offset }, { translateY: offset }] },
            ]}
          />
          {sketchBody}
        </View>
      );
    }

    return (
      <View style={[styles.shadowWrap, { borderRadius: cardRadius, shadowOpacity: 0, elevation: 0 }, hardWebShadow, style]}>
        {sketchBody}
      </View>
    );
  }

  const outlineStyle: ViewStyle = colors.style === 'cartoon'
    ? { borderWidth: colors.surfaceBorderWidth, borderColor: colors.surfaceBorder, borderStyle: colors.surfaceBorderStyle }
    : {};

  const gradientCard = (
    <LinearGradient
      colors={colors.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== cardSize.width || height !== cardSize.height) {
          setCardSize({ width, height });
        }
      }}
      style={[styles.card, { borderRadius: cardRadius }, outlineStyle]}
    >
      <CardWaveBackdrop animated={animated} waveKey={waveKey} width={cardSize.width} height={cardSize.height} />
      {children}
    </LinearGradient>
  );

  if (Platform.OS !== 'web' && colors.hardShadow) {
    const { offset, color } = colors.hardShadow;
    return (
      <View style={[styles.shadowWrap, { borderRadius: cardRadius, shadowOpacity: 0, elevation: 0 }, style]}>
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: color, borderRadius: cardRadius, transform: [{ translateX: offset }, { translateY: offset }] },
          ]}
        />
        {gradientCard}
      </View>
    );
  }

  return (
    <View style={[styles.shadowWrap, { borderRadius: cardRadius, shadowColor: colors.gradient[1] }, hardWebShadow, style]}>
      {gradientCard}
    </View>
  );
}

const styles = StyleSheet.create({
  nominalRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, alignSelf: 'stretch' },
  nominalValWrap: { position: 'relative', flexShrink: 1, alignSelf: 'flex-start' },
  highlighter: { position: 'absolute', left: -3, right: -4, borderRadius: 4, transform: [{ rotate: '-0.8deg' }] },
  rp: { fontFamily: fonts.bold },
  nominal: { fontFamily: fonts.display, letterSpacing: -0.8, fontVariant: ['tabular-nums'], flexShrink: 1 },
  shadowWrap: { borderRadius: radius.card + 4, shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 8 },
  card: { borderRadius: radius.card + 4, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 14, gap: 2 },
  waveLayer: { position: 'absolute', left: -18, right: -18, top: -12, bottom: -12 },
  rings: { position: 'absolute', right: -40, top: -30 },
  sweepFill: { flex: 1 },
});
