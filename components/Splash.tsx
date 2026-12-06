import { useEffect, useRef } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../constants/type';
import { LogoMark } from './Logo';

const native = Platform.OS !== 'web';
const outExpo = Easing.out(Easing.exp);

/**
 * Opening moment: the mark lands on the indigo field, the coin settles, then the wordmark rises.
 * Calls onDone once the sequence has played. If the app is still loading after that, the parent sets
 * `waiting` and a quiet spinner appears.
 */
export function Splash({ onDone, waiting }: { onDone: () => void; waiting: boolean }) {
  const { colors } = useTheme();
  const mark = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const line = useRef(new Animated.Value(0)).current;
  const finished = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const done = () => {
      if (cancelled || finished.current) return;
      finished.current = true;
      onDone();
    };
    AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        mark.setValue(1); word.setValue(1); line.setValue(1);
        setTimeout(done, 220);
        return;
      }
      Animated.sequence([
        Animated.spring(mark, { toValue: 1, damping: 16, stiffness: 200, mass: 0.8, useNativeDriver: native }),
        Animated.stagger(80, [
          Animated.timing(word, { toValue: 1, duration: 260, easing: outExpo, useNativeDriver: native }),
          Animated.timing(line, { toValue: 1, duration: 260, easing: outExpo, useNativeDriver: native }),
        ]),
        Animated.delay(100),
      ]).start(done);
    });
    return () => { cancelled = true; };
  }, [mark, word, line, onDone]);

  const rise = (value: Animated.Value) => ({
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  });

  return (
    <LinearGradient colors={colors.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.rings} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={420} height={420} viewBox="0 0 420 420">
          <Circle cx={300} cy={120} r={150} fill="#FFFFFF" opacity={0.06} />
          <Circle cx={360} cy={50} r={90} fill="#FFFFFF" opacity={0.07} />
        </Svg>
      </View>
      <View style={styles.center} accessible accessibilityRole="header" accessibilityLabel="UangQ, memuat">
        <Animated.View style={[styles.tile, {
          opacity: mark,
          transform: [
            { scale: mark.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) },
            { rotate: mark.interpolate({ inputRange: [0, 1], outputRange: ['-14deg', '0deg'] }) },
          ],
        }]}>
          <LogoMark size={64} color={colors.gradient[0]} ground="#FFFFFF" coinInk="#FFFFFF" />
        </Animated.View>
        <Animated.Text style={[styles.word, { color: colors.noteInk }, rise(word)]}>UangQ</Animated.Text>
        <Animated.Text style={[styles.line, { color: colors.noteSoft }, rise(line)]}>Catat uang secepat Anda membayar</Animated.Text>
      </View>
      <View style={styles.foot}>
        {waiting && <ActivityIndicator accessibilityLabel="Masih memuat" color={colors.noteSoft} />}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', height: '100%', alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  rings: { position: 'absolute', right: -140, top: -60, pointerEvents: 'none' },
  center: { alignItems: 'center', gap: 6 },
  tile: {
    width: 104, height: 104, borderRadius: 32, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', marginBottom: 18,
    shadowColor: '#1E1B4B', shadowOpacity: 0.3, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 10,
  },
  word: { fontFamily: fonts.display, fontSize: 38, letterSpacing: -1.2 },
  line: { fontFamily: fonts.medium, fontSize: 15 },
  foot: { position: 'absolute', bottom: 64, height: 24 },
});
