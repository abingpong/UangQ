import { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { Card } from './FinanceUI';
import { useReduceMotion } from './RevealMotion';

const NATIVE_DRIVER = Platform.OS !== 'web';

export function SkeletonBlock({
  width = '100%',
  height = 14,
  radius,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (reduceMotion) {
      pulse.setValue(0.55);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0.42,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, pulse]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width,
          height,
          borderRadius: radius ?? Math.min(10, colors.controlRadius),
          backgroundColor: colors.bgInput,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

export function HomeSkeleton() {
  return (
    <View style={styles.stack} accessibilityLabel="Memuat Beranda">
      <Card style={styles.heroCard}>
        <SkeletonBlock width="42%" height={13} />
        <SkeletonBlock width="68%" height={34} radius={12} />
        <View style={styles.row2}>
          <SkeletonBlock width="48%" height={50} radius={12} />
          <SkeletonBlock width="48%" height={50} radius={12} />
        </View>
      </Card>
      <View style={styles.row2}>
        <SkeletonBlock width="48%" height={60} radius={16} />
        <SkeletonBlock width="48%" height={60} radius={16} />
      </View>
      <View style={styles.row4}>
        <SkeletonBlock width="22%" height={58} radius={14} />
        <SkeletonBlock width="22%" height={58} radius={14} />
        <SkeletonBlock width="22%" height={58} radius={14} />
        <SkeletonBlock width="22%" height={58} radius={14} />
      </View>
      <Card style={styles.listCard}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.itemRow}>
            <SkeletonBlock width={34} height={34} radius={11} />
            <View style={styles.itemBody}>
              <SkeletonBlock width="58%" height={13} />
              <SkeletonBlock width="36%" height={10} />
            </View>
            <SkeletonBlock width={68} height={13} />
          </View>
        ))}
      </Card>
    </View>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <View accessibilityLabel="Memuat daftar">
      <Card style={styles.listCard}>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i} style={styles.itemRow}>
            <SkeletonBlock width={38} height={38} radius={12} />
            <View style={styles.itemBody}>
              <SkeletonBlock width="55%" height={14} />
              <SkeletonBlock width="38%" height={11} />
            </View>
            <SkeletonBlock width={72} height={14} />
          </View>
        ))}
      </Card>
    </View>
  );
}

export function ReportSkeleton() {
  return (
    <View style={styles.stack} accessibilityLabel="Memuat laporan">
      <Card style={styles.heroCard}>
        <SkeletonBlock width="36%" height={13} />
        <SkeletonBlock width="62%" height={32} radius={12} />
        <View style={styles.row2}>
          <SkeletonBlock width="48%" height={48} radius={12} />
          <SkeletonBlock width="48%" height={48} radius={12} />
        </View>
      </Card>
      <Card style={styles.chartCard}>
        <SkeletonBlock width="45%" height={16} />
        <View style={styles.chartBody}>
          <SkeletonBlock width={94} height={94} radius={47} />
          <View style={styles.itemBody}>
            <SkeletonBlock width="80%" height={13} />
            <SkeletonBlock width="65%" height={13} />
          </View>
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  heroCard: { gap: 12, padding: 18 },
  chartCard: { gap: 12, padding: 14 },
  chartBody: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  listCard: { gap: 12, padding: 14 },
  row2: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  row4: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemBody: { flex: 1, gap: 6 },
});
