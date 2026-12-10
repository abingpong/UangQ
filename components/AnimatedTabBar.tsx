import { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { ChartPie, House, Plus, ReceiptText, UserRound } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { fonts } from '../constants/type';
import { useLanguage } from '../context/LanguageContext';
import type { TranslationKey } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import type { ThemeColors } from '../context/ThemeContext';
import { useTour } from '../context/TourContext';
import type { TourTarget } from '../context/TourContext';
import { tapLight } from '../lib/haptics';

const HIDDEN_ON = ['TransactionForm', 'Accounts', 'Transfer', 'Budgets', 'Goals', 'Debts', 'Recurring', 'Categories', 'Feedback'];
const PILL_HEIGHT = 62;
const PILL_RADIUS = 22;
const HEADROOM = 20;
const PILL_PAD_X = 12;
const NOTCH_HALF_W = 28;
const NOTCH_DEPTH = 24;
const BUBBLE_SIZE = 44;

const TAB_META: Record<string, { icon: LucideIcon; key: TranslationKey; tourTarget?: TourTarget }> = {
  Beranda: { icon: House, key: 'tab_home' },
  Riwayat: { icon: ReceiptText, key: 'tab_history', tourTarget: 'history' },
  Laporan: { icon: ChartPie, key: 'tab_report', tourTarget: 'report' },
  Akun: { icon: UserRound, key: 'tab_account', tourTarget: 'account' },
};

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const r1 = (n: number) => Math.round(n * 10) / 10;

function slotCenterX(index: number, width: number, slotCount: number) {
  const inner = Math.max(0, width - PILL_PAD_X * 2);
  const slotW = inner / slotCount;
  return PILL_PAD_X + (index + 0.5) * slotW;
}

function buildNotchedPillPath(W: number, H: number, R: number, cx: number): string {
  const hw = Math.min(NOTCH_HALF_W, Math.max(18, (W - 2 * R) / 10));
  const nx = Math.max(R + hw * 0.6, Math.min(W - R - hw * 0.6, cx));
  const x1 = Math.max(R, nx - hw);
  const x2 = Math.min(W - R, nx + hw);
  const d = NOTCH_DEPTH;

  return [
    `M${R} 0`,
    `L${r1(x1)} 0`,
    `C${r1(x1 + (nx - x1) * 0.46)} 0, ${r1(nx - (nx - x1) * 0.52)} ${d}, ${r1(nx)} ${d}`,
    `C${r1(nx + (x2 - nx) * 0.52)} ${d}, ${r1(x2 - (x2 - nx) * 0.46)} 0, ${r1(x2)} 0`,
    `L${r1(W - R)} 0`,
    `A${R} ${R} 0 0 1 ${r1(W)} ${R}`,
    `L${r1(W)} ${r1(H - R)}`,
    `A${R} ${R} 0 0 1 ${r1(W - R)} ${r1(H)}`,
    `L${R} ${r1(H)}`,
    `A${R} ${R} 0 0 1 0 ${r1(H - R)}`,
    `L0 ${R}`,
    `A${R} ${R} 0 0 1 ${R} 0`,
    'Z',
  ].join(' ');
}

const NotchedIndicator = memo(function NotchedIndicator({
  barWidth,
  slotCount,
  visualIndex,
  fanOpen,
  ActiveIcon,
  reduceMotion,
  colors,
}: {
  barWidth: number;
  slotCount: number;
  visualIndex: number;
  fanOpen: boolean;
  ActiveIcon: LucideIcon;
  reduceMotion: boolean;
  colors: ThemeColors;
}) {
  const [notchX, setNotchX] = useState<number | null>(null);
  const currentNotchRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const bubblePop = useRef(new Animated.Value(1)).current;
  const plusSpin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduceMotion) {
      plusSpin.setValue(fanOpen ? 1 : 0);
      return;
    }
    Animated.spring(plusSpin, {
      toValue: fanOpen ? 1 : 0,
      damping: 14,
      stiffness: 210,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [fanOpen, reduceMotion, plusSpin]);

  useEffect(() => {
    if (barWidth <= 0) return;
    const target = slotCenterX(visualIndex, barWidth, slotCount);
    const from = currentNotchRef.current;

    if (from === null || reduceMotion) {
      currentNotchRef.current = target;
      setNotchX(target);
      return;
    }

    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const start = Date.now();
    const duration = 320;
    const tick = () => {
      const progress = Math.min(1, (Date.now() - start) / duration);
      const k = easeOutCubic(progress);
      const nextX = from + (target - from) * k;
      currentNotchRef.current = nextX;
      setNotchX(nextX);
      if (progress < 1) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    bubblePop.setValue(0.65);
    Animated.spring(bubblePop, {
      toValue: 1,
      damping: 13,
      stiffness: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start();

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [visualIndex, barWidth, slotCount, reduceMotion, bubblePop]);

  if (barWidth <= 0) return null;
  const cx = notchX ?? slotCenterX(visualIndex, barWidth, slotCount);

  const bubbleSolid = colors.sketchInk
    ? [colors.noteHighlight ?? '#FCE96A', colors.noteHighlight ?? '#FCE96A'] as const
    : [colors.gradient[0], colors.gradient[2]] as const;
  const bubbleIconColor = colors.sketchInk ? colors.ink : colors.noteInk;
  const bubbleOutlineStyle = colors.sketchInk
    ? { borderWidth: 1.75, borderColor: colors.ink }
    : colors.hardShadow
      ? { borderWidth: 2, borderColor: colors.surfaceBorder }
      : null;

  return (
    <>
      <View
        style={[
          styles.pillShadow,
          {
            shadowColor: colors.shadow,
            shadowOpacity: colors.dark ? 0.35 : colors.sketchInk ? 0.08 : 0.1,
          },
        ]}
      >
        <Svg width={barWidth} height={PILL_HEIGHT}>
          <Path
            d={buildNotchedPillPath(barWidth, PILL_HEIGHT, PILL_RADIUS, cx)}
            fill={colors.bgTabBar}
            stroke={colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : 'none'}
            strokeWidth={colors.surfaceBorderWidth > 0 ? Math.min(2, colors.surfaceBorderWidth) : 0}
          />
        </Svg>
      </View>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.bubbleWrap,
          {
            left: cx - BUBBLE_SIZE / 2,
            shadowColor: colors.sketchInk ? colors.shadow : colors.accent,
            transform: [
              { translateY: bubblePop.interpolate({ inputRange: [0.65, 1], outputRange: [10, 0] }) },
              { scale: bubblePop.interpolate({ inputRange: [0.65, 1], outputRange: [0.82, 1] }) },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={bubbleSolid}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.bubble, bubbleOutlineStyle]}
        >
          {fanOpen ? (
            <Animated.View
              style={{
                transform: [
                  { rotate: plusSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) },
                ],
              }}
            >
              <Plus size={22} color={bubbleIconColor} strokeWidth={2.6} />
            </Animated.View>
          ) : (
            <ActiveIcon size={20} color={bubbleIconColor} strokeWidth={2.3} />
          )}
        </LinearGradient>
      </Animated.View>
    </>
  );
});

interface Props extends BottomTabBarProps {
  fanOpen: boolean;
  onToggleFan: () => void;
}

/**
 * Floating rounded-pill navigation bar with a liquid curved notch and elevated gradient bubble
 * that glides smoothly to the active tab, while slot 2 hosts the "+" branching action button.
 */
export default function AnimatedTabBar({ state, navigation, fanOpen, onToggleFan }: Props) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const { registerTarget } = useTour();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  const activeRoute = state.routes[state.index];
  const focusedChild = getFocusedRouteNameFromRoute(activeRoute) ?? '';
  const hidden = HIDDEN_ON.includes(focusedChild);
  const visualIndex = fanOpen ? 2 : state.index;

  if (hidden) return null;

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 10 : 8);
  const activeMeta = TAB_META[activeRoute?.name ?? 'Beranda'] ?? TAB_META.Beranda;
  const ActiveIcon = activeMeta.icon;

  return (
    <View style={[styles.outer, { backgroundColor: colors.bgScreen, paddingBottom: bottomPad }]}>
      <View
        onLayout={(event) => {
          const w = event.nativeEvent.layout.width;
          if (w > 0 && w !== barWidth) setBarWidth(w);
        }}
        style={styles.stage}
      >
        <NotchedIndicator
          barWidth={barWidth}
          slotCount={state.routes.length}
          visualIndex={visualIndex}
          fanOpen={fanOpen}
          ActiveIcon={ActiveIcon}
          reduceMotion={reduceMotion}
          colors={colors}
        />

        {/* 5 interactive slots */}
        <View style={styles.slotsRow}>
          {state.routes.map((route, index) => {
            if (route.name === 'Catat') {
              return (
                <View key={route.key} style={styles.slot}>
                  <View ref={(node) => registerTarget('capture', node)} collapsable={false}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={fanOpen ? 'Tutup menu catat transaksi' : t('tab_record')}
                      accessibilityHint="Pilih rekam suara, foto nota, atau tulis manual"
                      onPress={() => { tapLight(); onToggleFan(); }}
                      style={({ pressed }) => [
                        styles.plusBtn,
                        !fanOpen && {
                          backgroundColor: colors.accentSoft,
                          borderWidth: colors.sketchInk ? 1.5 : 0,
                          borderColor: colors.sketchInk ? colors.ink : 'transparent',
                        },
                        { transform: [{ scale: pressed ? 0.92 : 1 }] },
                      ]}
                    >
                      {fanOpen ? (
                        <View style={styles.catLabelWrap}>
                          <View style={styles.iconSlot} />
                          <Text numberOfLines={1} style={[styles.tabLabel, { color: colors.tabActive, fontFamily: colors.fontSemibold }]}>{t('tab_record')}</Text>
                        </View>
                      ) : (
                        <Plus size={22} color={colors.sketchInk ? colors.ink : colors.accent} strokeWidth={2.5} />
                      )}
                    </Pressable>
                  </View>
                </View>
              );
            }

            const focused = !fanOpen && state.index === index;
            const meta = TAB_META[route.name] ?? { icon: House, key: 'tab_home' as TranslationKey };
            const label = t(meta.key);
            const Icon = meta.icon;

            const onPress = () => {
              tapLight();
              if (fanOpen) onToggleFan();
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <View key={route.key} style={styles.slot}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: focused }}
                  accessibilityLabel={label}
                  onPress={onPress}
                  style={styles.tabTouch}
                >
                  <View
                    ref={meta.tourTarget ? (node) => registerTarget(meta.tourTarget!, node) : undefined}
                    collapsable={false}
                    style={styles.tabInner}
                  >
                    <View style={styles.iconSlot}>
                      {!focused && <Icon size={20} color={colors.tabInactive} strokeWidth={2} />}
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.tabLabel,
                        { color: focused ? colors.tabActive : colors.tabInactive, fontFamily: colors.fontSemibold },
                      ]}
                    >
                      {label}
                    </Text>
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: 14,
    paddingTop: 2,
  },
  stage: {
    paddingTop: HEADROOM,
    height: PILL_HEIGHT + HEADROOM,
    justifyContent: 'flex-end',
  },
  pillShadow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: PILL_HEIGHT,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  bubbleWrap: {
    position: 'absolute',
    top: 2,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    shadowOpacity: 0.36,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
    zIndex: 4,
  },
  bubble: {
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: BUBBLE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotsRow: {
    height: PILL_HEIGHT,
    paddingHorizontal: PILL_PAD_X,
    flexDirection: 'row',
    alignItems: 'center',
  },
  slot: {
    flex: 1,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabTouch: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabInner: {
    minWidth: 50,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  iconSlot: {
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
  },
  plusBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catLabelWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
