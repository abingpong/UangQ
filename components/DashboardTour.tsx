import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import {
  ArrowLeft, ArrowRight, ChartPie, Mic, Plus, ReceiptText, UserRound, Wallet, X,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ActionButton } from './FinanceUI';
import { fonts, radius } from '../constants/type';
import { useTheme } from '../context/ThemeContext';
import { useTour } from '../context/TourContext';
import type { SpotlightRect, TourTarget } from '../context/TourContext';

interface TourStep {
  id: TourTarget;
  title: string;
  body: string;
  icon: LucideIcon;
  pad: number;
  radius: number;
  circular?: boolean;
}

export const DASHBOARD_TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'balance',
    title: 'Total saldo & arus kas',
    body: 'Gabungan seluruh saldo dompet aktif plus pemasukan dan pengeluaran bulan ini. Ketuk ikon mata kapan saja untuk menyembunyikan nominal.',
    icon: Wallet,
    pad: 4,
    radius: 24,
  },
  {
    id: 'wallets',
    title: 'Posisi saldo dompet',
    body: 'Lihat uang Anda tersimpan di mana saja—bank, e-wallet, maupun tunai—lengkap dengan logo asli dan persentasenya.',
    icon: Wallet,
    pad: 4,
    radius: 20,
  },
  {
    id: 'quick',
    title: 'Catat lewat suara & foto struk',
    body: 'Cukup ucapkan transaksi atau foto nota belanja. AI mengisi formulir otomatis, Anda tinggal periksa lalu simpan.',
    icon: Mic,
    pad: 4,
    radius: 20,
  },
  {
    id: 'capture',
    title: 'Tombol + cepat',
    body: 'Selalu siap di tengah bawah dari halaman mana saja untuk memilih rekam suara, foto nota, atau tulis manual.',
    icon: Plus,
    pad: 3,
    radius: 26,
    circular: true,
  },
  {
    id: 'history',
    title: 'Riwayat transaksi',
    body: 'Cari, filter per dompet, ubah, atau hapus transaksi kapan saja—saldo dompet otomatis ikut disesuaikan.',
    icon: ReceiptText,
    pad: 3,
    radius: 16,
  },
  {
    id: 'report',
    title: 'Laporan & ekspor CSV',
    body: 'Pantau grafik arus kas harian, mingguan, bulanan, atau kustom, rincian kategori, dan unduh file CSV.',
    icon: ChartPie,
    pad: 3,
    radius: 16,
  },
  {
    id: 'account',
    title: 'Akun & pengaturan',
    body: 'Kelola dompet Indonesia maupun internasional, ganti tema Terang/Gelap, dan atur keamanan akun.',
    icon: UserRound,
    pad: 3,
    radius: 16,
  },
];

interface AnimatedSpotlight extends SpotlightRect {
  radius: number;
}

function roundedHolePath(W: number, H: number, hole: AnimatedSpotlight): string {
  const x = Math.max(4, hole.x);
  const y = Math.max(4, hole.y);
  const w = Math.max(12, Math.min(hole.width, W - x - 4));
  const h = Math.max(12, Math.min(hole.height, H - y - 4));
  const r = Math.min(hole.radius, w / 2, h / 2);
  const outer = `M0 0 H${W} V${H} H0 Z`;
  const inner = [
    `M${x + r} ${y}`,
    `H${x + w - r}`,
    `A${r} ${r} 0 0 1 ${x + w} ${y + r}`,
    `V${y + h - r}`,
    `A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`,
    `H${x + r}`,
    `A${r} ${r} 0 0 1 ${x} ${y + h - r}`,
    `V${y + r}`,
    `A${r} ${r} 0 0 1 ${x + r} ${y}`,
    'Z',
  ].join(' ');
  return `${outer} ${inner}`;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function sameRect(a: SpotlightRect, b: SpotlightRect) {
  return (
    Math.abs(a.x - b.x) < 1.5
    && Math.abs(a.y - b.y) < 1.5
    && Math.abs(a.width - b.width) < 1.5
    && Math.abs(a.height - b.height) < 1.5
  );
}

/**
 * Interactive cutout spotlight + tight glowing ring + floating speech-bubble tooltip.
 * Lives inside MainTabNavigator so it covers both the dashboard and the live bottom tab bar.
 */
export default function DashboardTour({ containerRef }: { containerRef: RefObject<View | null> }) {
  const { colors } = useTheme();
  const { stepIndex, setStep, finishTour, scrollToTarget, measureTarget } = useTour();
  const [bounds, setBounds] = useState({ width: 0, height: 0 });
  const [spot, setSpot] = useState<AnimatedSpotlight | null>(null);
  const [targetSpot, setTargetSpot] = useState<AnimatedSpotlight | null>(null);
  const [shownIndex, setShownIndex] = useState(0);
  const currentSpotRef = useRef<AnimatedSpotlight | null>(null);
  const rafRef = useRef<number | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;
  const bubbleAnim = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  useEffect(() => {
    if (stepIndex === null) {
      currentSpotRef.current = null;
      setSpot(null);
      setTargetSpot(null);
      return;
    }
    if (reduceMotion) {
      pulse.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [stepIndex !== null, reduceMotion, pulse]);

  useEffect(() => {
    if (stepIndex === null || bounds.width <= 0 || bounds.height <= 0) return;
    let active = true;
    const clampedIndex = clamp(stepIndex, 0, DASHBOARD_TOUR_STEPS.length - 1);
    const step = DASHBOARD_TOUR_STEPS[clampedIndex];

    const measureSettled = async (): Promise<SpotlightRect | null> => {
      let prev: SpotlightRect | null = null;
      for (let attempt = 0; attempt < 9; attempt++) {
        if (!active) return null;
        const next = await measureTarget(step.id, containerRef.current);
        if (!active) return null;
        if (next && prev && sameRect(prev, next)) return next;
        if (next) prev = next;
        await sleep(55);
      }
      return prev;
    };

    const animateTo = (next: AnimatedSpotlight) => {
      setShownIndex(clampedIndex);
      setTargetSpot(next);
      const from = currentSpotRef.current;
      if (!from || reduceMotion) {
        currentSpotRef.current = next;
        setSpot(next);
        return;
      }
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      const start = Date.now();
      const duration = 320;
      const tick = () => {
        if (!active) return;
        const progress = Math.min(1, (Date.now() - start) / duration);
        const k = easeOutCubic(progress);
        const frame: AnimatedSpotlight = {
          x: from.x + (next.x - from.x) * k,
          y: from.y + (next.y - from.y) * k,
          width: from.width + (next.width - from.width) * k,
          height: from.height + (next.height - from.height) * k,
          radius: from.radius + (next.radius - from.radius) * k,
        };
        currentSpotRef.current = frame;
        setSpot(frame);
        if (progress < 1) rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    const run = async () => {
      await scrollToTarget(step.id);
      if (!active) return;
      const measured = await measureSettled();
      if (!active) return;

      let next: AnimatedSpotlight;
      if (measured) {
        const pad = step.pad;
        let w = measured.width + pad * 2;
        let h = Math.min(measured.height + pad * 2, bounds.height * 0.44);
        let x = measured.x - pad;
        let y = measured.y - pad;
        if (step.circular) {
          const side = Math.max(w, h);
          x -= (side - w) / 2;
          y -= (side - h) / 2;
          w = side;
          h = side;
        }
        next = {
          x: clamp(x, 6, Math.max(6, bounds.width - w - 6)),
          y: clamp(y, 6, Math.max(6, bounds.height - h - 6)),
          width: Math.min(w, bounds.width - 12),
          height: h,
          radius: step.circular ? Math.max(w, h) / 2 : step.radius,
        };
      } else {
        next = {
          x: 16,
          y: bounds.height * 0.25,
          width: Math.max(120, bounds.width - 32),
          height: 120,
          radius: 20,
        };
      }

      animateTo(next);
      bubbleAnim.setValue(reduceMotion ? 1 : 0);
      if (!reduceMotion) {
        Animated.timing(bubbleAnim, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      }
    };

    void run();
    return () => {
      active = false;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [stepIndex, bounds.width, bounds.height, reduceMotion, scrollToTarget, measureTarget, containerRef, bubbleAnim]);

  const visible = stepIndex !== null;
  const activeStepIndex = clamp(shownIndex, 0, DASHBOARD_TOUR_STEPS.length - 1);
  const step = DASHBOARD_TOUR_STEPS[activeStepIndex];
  const total = DASHBOARD_TOUR_STEPS.length;
  const first = activeStepIndex === 0;
  const last = activeStepIndex === total - 1;
  const Icon = step.icon;

  const anchor = targetSpot ?? spot;
  const margin = 14;
  const bubbleWidth = Math.min(392, Math.max(240, bounds.width - margin * 2));
  const targetCenterX = anchor ? anchor.x + anchor.width / 2 : bounds.width / 2;
  const bubbleLeft = clamp(targetCenterX - bubbleWidth / 2, margin, Math.max(margin, bounds.width - bubbleWidth - margin));
  const spaceBelow = anchor ? bounds.height - (anchor.y + anchor.height) : 0;
  const spaceAbove = anchor ? anchor.y : 0;
  const placeBelow = anchor ? (spaceBelow >= 220 || spaceBelow >= spaceAbove) : true;
  const tailOffset = clamp(targetCenterX - bubbleLeft - 9, 20, bubbleWidth - 38);

  const bubblePosStyle = anchor
    ? (placeBelow
      ? { top: Math.min(bounds.height - 220, anchor.y + anchor.height + 10) }
      : { bottom: Math.max(16, bounds.height - anchor.y + 10) })
    : { bottom: 32 };

  const slideDir = placeBelow ? 10 : -10;
  const bubbleMotion = {
    opacity: bubbleAnim,
    transform: [
      { translateY: bubbleAnim.interpolate({ inputRange: [0, 1], outputRange: [slideDir, 0] }) },
      { scale: bubbleAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
    ],
  };

  return (
    <View
      pointerEvents={visible ? 'auto' : 'none'}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0 && (width !== bounds.width || height !== bounds.height)) {
          setBounds({ width, height });
        }
      }}
      style={[styles.overlay, !visible && styles.hidden]}
    >
      {visible && bounds.width > 0 && bounds.height > 0 && (
        <>
          <Pressable accessibilityLabel="Tutup panduan" style={StyleSheet.absoluteFill} onPress={finishTour}>
            <Svg width={bounds.width} height={bounds.height}>
              {spot ? (
                <>
                  <Path d={roundedHolePath(bounds.width, bounds.height, spot)} fill="rgba(11, 10, 32, 0.74)" fillRule="evenodd" />
                  <Rect
                    x={Math.max(4, spot.x)}
                    y={Math.max(4, spot.y)}
                    width={Math.min(bounds.width - 8, spot.width)}
                    height={Math.min(bounds.height - 8, spot.height)}
                    rx={spot.radius}
                    stroke="#FFFFFF"
                    strokeWidth={2}
                    fill="none"
                  />
                </>
              ) : (
                <Rect x={0} y={0} width={bounds.width} height={bounds.height} fill="rgba(11, 10, 32, 0.74)" />
              )}
            </Svg>
          </Pressable>

          {spot && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                {
                  left: Math.max(2, spot.x - 2),
                  top: Math.max(2, spot.y - 2),
                  width: Math.min(bounds.width - 4, spot.width + 4),
                  height: Math.min(bounds.height - 4, spot.height + 4),
                  borderRadius: spot.radius + 2,
                  borderColor: '#9A8CFF',
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.22, 0.58] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.015] }) }],
                },
              ]}
            />
          )}

          {anchor && (
            <Animated.View
              accessibilityViewIsModal
              style={[styles.bubbleWrap, { left: bubbleLeft, width: bubbleWidth }, bubblePosStyle, bubbleMotion]}
            >
              {placeBelow && (
                <View style={[styles.tailRow, { paddingLeft: tailOffset }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Svg width={18} height={10} viewBox="0 0 18 10">
                    <Path d="M1 10 L9 1 L17 10 Z" fill={colors.bgModal} stroke={colors.border} strokeWidth={1} />
                    <Path d="M2 10 L16 10" stroke={colors.bgModal} strokeWidth={2} />
                  </Svg>
                </View>
              )}

              <View style={[styles.bubble, { backgroundColor: colors.bgModal, borderColor: colors.border }]}>
                <View style={styles.topRow}>
                  <View style={styles.stepGroup}>
                    <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
                      <Text accessibilityLiveRegion="polite" style={[styles.badgeText, { color: colors.accent }]}>
                        {activeStepIndex + 1} / {total}
                      </Text>
                    </View>
                    <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      {DASHBOARD_TOUR_STEPS.map((item, idx) => (
                        <View
                          key={item.id}
                          style={[
                            styles.dot,
                            idx === activeStepIndex
                              ? { width: 16, backgroundColor: colors.accent }
                              : { backgroundColor: idx < activeStepIndex ? colors.accent : colors.border },
                          ]}
                        />
                      ))}
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Lewati panduan"
                    onPress={finishTour}
                    hitSlop={8}
                    style={({ pressed }) => [styles.skip, { backgroundColor: pressed ? colors.bgInput : 'transparent' }]}
                  >
                    <Text style={[styles.skipText, { color: colors.textSecondary }]}>Lewati</Text>
                    <X size={15} color={colors.textSecondary} />
                  </Pressable>
                </View>

                <View style={styles.headRow}>
                  <View style={[styles.iconTile, { backgroundColor: colors.accentSoft }]}>
                    <Icon size={20} color={colors.accent} strokeWidth={2.2} />
                  </View>
                  <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>{step.title}</Text>
                </View>

                <Text style={[styles.body, { color: colors.textSecondary }]}>{step.body}</Text>

                <View style={styles.actions}>
                  {!first && (
                    <View style={styles.backWrap}>
                      <ActionButton
                        label="Kembali"
                        variant="secondary"
                        icon={<ArrowLeft size={16} color={colors.textPrimary} />}
                        onPress={() => setStep(activeStepIndex - 1)}
                      />
                    </View>
                  )}
                  <View style={styles.nextWrap}>
                    <ActionButton
                      label={last ? 'Selesai' : 'Lanjut'}
                      icon={!last ? <ArrowRight size={17} color={colors.onAccent} /> : undefined}
                      onPress={() => (last ? finishTour() : setStep(activeStepIndex + 1))}
                    />
                  </View>
                </View>
              </View>

              {!placeBelow && (
                <View style={[styles.tailRowBottom, { paddingLeft: tailOffset }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <Svg width={18} height={10} viewBox="0 0 18 10">
                    <Path d="M1 0 L9 9 L17 0 Z" fill={colors.bgModal} stroke={colors.border} strokeWidth={1} />
                    <Path d="M2 0 L16 0" stroke={colors.bgModal} strokeWidth={2} />
                  </Svg>
                </View>
              )}
            </Animated.View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 999, elevation: 30 },
  hidden: { opacity: 0 },
  pulseRing: { position: 'absolute', borderWidth: 2 },
  bubbleWrap: { position: 'absolute' },
  tailRow: { marginBottom: -1, zIndex: 2 },
  tailRowBottom: { marginTop: -1, zIndex: 2 },
  bubble: {
    borderRadius: radius.card + 2,
    borderWidth: 1,
    padding: 16,
    gap: 10,
    shadowColor: '#0E0C28',
    shadowOpacity: 0.25,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  stepGroup: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.chip },
  badgeText: { fontFamily: fonts.bold, fontSize: 12 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  skip: { minHeight: 44, paddingHorizontal: 8, borderRadius: radius.control, flexDirection: 'row', alignItems: 'center', gap: 4 },
  skipText: { fontFamily: fonts.semibold, fontSize: 13 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconTile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 17.5, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  backWrap: { flex: 1 },
  nextWrap: { flex: 1.3 },
});
