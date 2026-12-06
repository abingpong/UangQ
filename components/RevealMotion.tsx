import { memo, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Text } from 'react-native';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import { scrambleFormattedNumber } from '../lib/scramble';

const NATIVE_DRIVER = Platform.OS !== 'web';
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

let reduceMotionCached = false;
let reduceMotionInit: Promise<boolean> | null = null;
const listeners = new Set<(enabled: boolean) => void>();

function ensureReduceMotionLoaded() {
  if (reduceMotionInit) return;
  reduceMotionInit = AccessibilityInfo.isReduceMotionEnabled()
    .then((enabled) => {
      reduceMotionCached = enabled;
      for (const cb of listeners) cb(enabled);
      return enabled;
    })
    .catch(() => false);
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
    reduceMotionCached = enabled;
    for (const cb of listeners) cb(enabled);
  });
}

export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(reduceMotionCached);
  useEffect(() => {
    ensureReduceMotionLoaded();
    if (reduceMotionCached !== reduced) setReduced(reduceMotionCached);
    listeners.add(setReduced);
    return () => {
      listeners.delete(setReduced);
    };
  }, [reduced]);
  return reduced;
}

/**
 * Isolated scramble-to-full numeric reveal. Only this leaf re-renders during frames so parent
 * cards and screens stay completely idle until the final string locks in.
 */
export const ScrambleText = memo(function ScrambleText({
  text,
  active = true,
  triggerKey,
  duration = 850,
  delay = 0,
  style,
  numberOfLines,
  adjustsFontSizeToFit,
}: {
  text: string;
  active?: boolean;
  triggerKey?: string | number;
  duration?: number;
  delay?: number;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  adjustsFontSizeToFit?: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const hasDigits = /\d/.test(text);
  const shouldAnimate = active && !reduceMotion && hasDigits;
  const [display, setDisplay] = useState(() => (shouldAnimate ? scrambleFormattedNumber(text, 0, 0) : text));

  useEffect(() => {
    if (!shouldAnimate) {
      setDisplay(text);
      return;
    }

    let rafId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;
    let lastTick = -1;

    setDisplay(scrambleFormattedNumber(text, 0, 0));

    const startLoop = () => {
      if (cancelled) return;
      const startTime = Date.now();
      const safeDuration = Math.max(120, duration);
      const step = () => {
        if (cancelled) return;
        const elapsed = Date.now() - startTime;
        const progress = Math.min(1, elapsed / safeDuration);
        if (progress >= 1) {
          setDisplay(text);
          return;
        }
        const tick = Math.floor(elapsed / 36);
        if (tick !== lastTick) {
          lastTick = tick;
          setDisplay(scrambleFormattedNumber(text, easeOutCubic(progress), tick));
        }
        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    };

    if (delay > 0) {
      timerId = setTimeout(startLoop, delay);
    } else {
      startLoop();
    }

    return () => {
      cancelled = true;
      if (timerId !== null) clearTimeout(timerId);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [text, shouldAnimate, triggerKey, duration, delay]);

  return (
    <Text numberOfLines={numberOfLines} adjustsFontSizeToFit={adjustsFontSizeToFit} style={style}>
      {shouldAnimate ? display : text}
    </Text>
  );
});

/** Staggered smooth fade + vertical glide (+ optional subtle scale) entrance animation. */
export const Entrance = memo(function Entrance({
  children,
  delay = 0,
  duration = 420,
  distance = 18,
  scaleFrom = 0.985,
  style,
  playKey,
}: {
  children: ReactNode;
  delay?: number;
  duration?: number;
  distance?: number;
  scaleFrom?: number;
  style?: StyleProp<ViewStyle>;
  playKey?: string | number;
}) {
  const reduceMotion = useReduceMotion();
  const anim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      anim.setValue(1);
      return;
    }
    anim.setValue(0);
    const animation = Animated.sequence([
      ...(delay > 0 ? [Animated.delay(delay)] : []),
      Animated.timing(anim, {
        toValue: 1,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: NATIVE_DRIVER,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, playKey, delay, duration, anim]);

  if (reduceMotion) {
    return <Animated.View style={style}>{children}</Animated.View>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [
            { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) },
            { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [scaleFrom, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
});

/** Radial scale + gentle spin bloom for Donut / Pie charts. */
export const ChartBloom = memo(function ChartBloom({
  children,
  delay = 220,
  duration = 520,
  style,
  playKey,
}: {
  children: ReactNode;
  delay?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  playKey?: string | number;
}) {
  const reduceMotion = useReduceMotion();
  const anim = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;

  useEffect(() => {
    if (reduceMotion) {
      anim.setValue(1);
      return;
    }
    anim.setValue(0);
    const animation = Animated.sequence([
      ...(delay > 0 ? [Animated.delay(delay)] : []),
      Animated.timing(anim, {
        toValue: 1,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: NATIVE_DRIVER,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, playKey, delay, duration, anim]);

  if (reduceMotion) {
    return <Animated.View style={style}>{children}</Animated.View>;
  }

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [
            { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.84, 1] }) },
            { rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['-16deg', '0deg'] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
});
