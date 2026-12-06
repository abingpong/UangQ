import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowRight, Banknote, Building2, Check, Mic, Smartphone } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius, size } from '../constants/type';
import { CategoryIcon, categoryLook } from '../components/CategoryIcon';
import { GradientCard, Nominal } from '../components/Money';
import { Donut } from '../components/Donut';
import { LogoMark } from '../components/Logo';

type Destination = 'Register' | 'Login';

const SLIDES = [
  {
    key: 'voice',
    title: 'Catat cukup dengan bicara',
    body: 'Ucapkan “makan siang 25 ribu”. UangQ mengisi nominal, kategori, dan catatannya untuk Anda periksa.',
  },
  {
    key: 'receipt',
    title: 'Foto struk, langsung terisi',
    body: 'Arahkan kamera ke nota belanja. Total, tanggal, dan nama toko terbaca otomatis.',
  },
  {
    key: 'balance',
    title: 'Semua dompet, satu layar',
    body: 'Tunai, rekening bank, dan e-wallet terpisah rapi. Laporan bulanan siap dibagikan.',
  },
] as const;

/** First-run introduction: three product scenes, then sign-up. Shown once per device. */
export default function IntroScreen({ onFinish }: { onFinish: (next: Destination) => void }) {
  const { colors } = useTheme();
  const window = useWindowDimensions();
  // The web build is a phone-width column (App.tsx), so a slide is never wider than that column.
  const width = Platform.OS === 'web' ? Math.min(window.width, 440) : window.width;
  const scroller = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;

  function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    if (next !== index && next >= 0 && next < SLIDES.length) setIndex(next);
  }

  function advance() {
    if (last) return onFinish('Register');
    scroller.current?.scrollTo({ x: width * (index + 1), animated: true });
    setIndex(index + 1);
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]}>
      <View style={styles.top}>
        <View style={styles.brand}>
          <LogoMark size={28} color={colors.accent} ground={colors.bgPrimary} coinInk={colors.onAccent} legend={false} />
          <Text style={[styles.brandName, { color: colors.textPrimary }]}>UangQ</Text>
        </View>
        {!last && (
          <Pressable accessibilityRole="button" onPress={() => onFinish('Register')} hitSlop={10} style={styles.skip}>
            <Text style={[styles.skipText, { color: colors.textSecondary }]}>Lewati</Text>
          </Pressable>
        )}
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        style={styles.pager}
      >
        {SLIDES.map((slide, position) => (
          <View
            key={slide.key}
            style={[styles.slide, { width }]}
            accessibilityElementsHidden={position !== index}
            importantForAccessibility={position === index ? 'auto' : 'no-hide-descendants'}
          >
            <View style={styles.stage}>
              {slide.key === 'voice' ? <VoiceScene /> : slide.key === 'receipt' ? <ReceiptScene /> : <BalanceScene />}
            </View>
            <View style={styles.copy}>
              <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>{slide.title}</Text>
              <Text style={[styles.body, { color: colors.textSecondary }]}>{slide.body}</Text>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.bottom}>
        <View style={styles.dots} accessible accessibilityLabel={`Halaman ${index + 1} dari ${SLIDES.length}`}>
          {SLIDES.map((slide, position) => (
            <View key={slide.key} style={[styles.dot, position === index ? { width: 24, backgroundColor: colors.accent } : { backgroundColor: colors.border }]} />
          ))}
        </View>
        {last ? (
          <Pressable
            accessibilityRole="button"
            onPress={advance}
            style={({ pressed }) => [styles.start, { backgroundColor: colors.accent, shadowColor: colors.accent, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
          >
            <Text style={[styles.startText, { color: colors.onAccent }]}>Buat akun</Text>
            <ArrowRight size={20} color={colors.onAccent} />
          </Pressable>
        ) : (
          <NextButton progress={(index + 1) / SLIDES.length} label="Berikutnya" onPress={advance} />
        )}
      </View>
      <View style={styles.signIn}>
        <Text style={[styles.signInPrompt, { color: colors.textSecondary }]}>Sudah punya akun?</Text>
        <Pressable accessibilityRole="button" onPress={() => onFinish('Login')} hitSlop={8} style={styles.signInHit}>
          <Text style={[styles.signInLink, { color: colors.accent }]}>Masuk</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

/** Round forward button wrapped in a ring that fills one third per slide. */
function NextButton({ progress, label, onPress }: { progress: number; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const outer = 76;
  const stroke = 3;
  const r = (outer - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const dash = circumference * progress;
  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={outer} height={outer}>
          <Circle cx={outer / 2} cy={outer / 2} r={r} stroke={colors.accentSoft} strokeWidth={stroke} fill="none" />
          <Circle cx={outer / 2} cy={outer / 2} r={r} stroke={colors.accent} strokeWidth={stroke} fill="none" strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={circumference / 4} />
        </Svg>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [styles.next, { backgroundColor: colors.accent, shadowColor: colors.accent, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
      >
        <ArrowRight size={24} color={colors.onAccent} />
      </Pressable>
    </View>
  );
}

/** Soft disc the scene's pieces sit on. */
function Stage({ tint, children }: { tint: string; children: ReactNode }) {
  return (
    <View style={styles.sceneBox} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.disc, { backgroundColor: tint }]} />
      {children}
    </View>
  );
}

function VoiceScene() {
  const { colors, formatNumber } = useTheme();
  const food = categoryLook('Makanan & Minuman');
  return (
    <Stage tint={colors.accentSoft}>
      <View style={[styles.bubble, { backgroundColor: colors.bgCard, shadowColor: colors.accent }]}>
        <Text style={[styles.bubbleText, { color: colors.textPrimary }]}>“makan siang 25 ribu”</Text>
        <View style={[styles.bubbleTail, { borderTopColor: colors.bgCard }]} />
      </View>
      <View style={styles.micWrap}>
        <View style={[styles.micRing, { width: 168, height: 168, borderColor: colors.accent, opacity: 0.14 }]} />
        <View style={[styles.micRing, { width: 132, height: 132, borderColor: colors.accent, opacity: 0.26 }]} />
        <LinearGradient colors={colors.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.mic}>
          <Mic size={40} color="#FFFFFF" />
        </LinearGradient>
      </View>
      <View style={[styles.txCard, { backgroundColor: colors.bgCard, shadowColor: '#1E1B4B' }]}>
        <CategoryIcon name="Makanan & Minuman" type="expense" size={40} />
        <View style={styles.txText}>
          <Text style={[styles.txTitle, { color: colors.textPrimary }]}>Makan siang</Text>
          <Text style={[styles.txMeta, { color: food.color }]}>Makanan & Minuman</Text>
        </View>
        <Text style={[styles.txAmount, { color: colors.red }]}>−{formatNumber(25000)}</Text>
      </View>
    </Stage>
  );
}

function ReceiptScene() {
  const { colors } = useTheme();
  const paper = colors.dark ? '#F4F2FF' : '#FFFFFF';
  const ink = '#1F1B3A';
  const faint = '#D9D6EA';
  const w = 176;
  const teeth = Array.from({ length: 11 }, (_, i) => `L${(i + 0.5) * (w / 11)} 10 L${(i + 1) * (w / 11)} 0`).join(' ');
  return (
    <Stage tint={colors.greenBg}>
      <View style={styles.receiptWrap}>
        {(['tl', 'tr', 'bl', 'br'] as const).map((corner) => (
          <View key={corner} style={[styles.corner, styles[corner], { borderColor: colors.green }]} />
        ))}
        <View style={[styles.receipt, { backgroundColor: paper, shadowColor: '#0F172A' }]}>
          <Text style={[styles.store, { color: ink }]}>TOKO SEGAR</Text>
          <Text style={[styles.receiptDate, { color: '#6B6785' }]}>05/12/2026 · 12.41</Text>
          {[0.82, 0.64, 0.74].map((fill, row) => (
            <View key={row} style={styles.receiptRow}>
              <View style={[styles.receiptBar, { width: `${fill * 62}%`, backgroundColor: faint }]} />
              <View style={[styles.receiptBar, { width: '22%', backgroundColor: faint }]} />
            </View>
          ))}
          <View style={[styles.rule, { borderColor: faint }]} />
          <View style={styles.receiptRow}>
            <Text style={[styles.totalLabel, { color: ink }]}>TOTAL</Text>
            <Text style={[styles.totalValue, { color: ink }]}>86.500</Text>
          </View>
          <View style={[styles.scan, { backgroundColor: colors.green }]} />
        </View>
        <Svg width={w} height={10} style={{ marginTop: -1 }}>
          <Path d={`M0 0 ${teeth} Z`} fill={paper} />
        </Svg>
      </View>
      <View style={[styles.readPill, { backgroundColor: colors.green }]}>
        <Check size={15} color="#FFFFFF" strokeWidth={3} />
        <Text style={styles.readText}>Terbaca Rp86.500</Text>
      </View>
    </Stage>
  );
}

function BalanceScene() {
  const { colors, formatNumber } = useTheme();
  const slices = (['Makanan & Minuman', 'Transportasi', 'Belanja'] as const).map((label, i) => ({ label, short: ['Makan', 'Transport', 'Belanja'][i], value: [46, 30, 24][i], color: categoryLook(label).color }));
  return (
    <Stage tint={colors.accentSoft}>
      <GradientCard style={styles.miniCard}>
        <Text style={[styles.miniLabel, { color: colors.noteSoft }]}>Total saldo</Text>
        <Nominal value={formatNumber(4250000)} color={colors.noteInk} max={28} min={20} />
        <View style={styles.walletRow}>
          {([[Banknote, 'Tunai'], [Building2, 'BCA'], [Smartphone, 'GoPay']] as const).map(([Icon, name]) => (
            <View key={name} style={styles.walletChip}>
              <Icon size={14} color={colors.noteInk} />
              <Text style={[styles.walletName, { color: colors.noteInk }]}>{name}</Text>
            </View>
          ))}
        </View>
      </GradientCard>
      <View style={[styles.chartCard, { backgroundColor: colors.bgCard, shadowColor: '#1E1B4B' }]}>
        <Donut slices={slices} center="Des" caption="2026" size={76} stroke={11} />
        <View style={styles.legend}>
          {slices.map((slice) => (
            <View key={slice.label} style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: slice.color }]} />
              <Text numberOfLines={1} style={[styles.legendText, { color: colors.textSecondary }]}>{slice.short}</Text>
              <Text style={[styles.legendValue, { color: colors.textPrimary }]}>{slice.value}%</Text>
            </View>
          ))}
        </View>
      </View>
    </Stage>
  );
}

const lift = { shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 6 } as const;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 22, paddingTop: 8, minHeight: 52 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandName: { fontFamily: fonts.display, fontSize: 18, letterSpacing: -0.4 },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  skipText: { fontFamily: fonts.semibold, fontSize: 15 },
  pager: { flex: 1 },
  slide: { flex: 1, paddingHorizontal: 26, justifyContent: 'center', gap: 28 },
  stage: { alignItems: 'center' },
  copy: { gap: 10 },
  title: { fontFamily: fonts.display, fontSize: 28, letterSpacing: -0.8, lineHeight: 34 },
  body: { fontFamily: fonts.regular, fontSize: size.body + 1, lineHeight: 24 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 26, paddingTop: 8 },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  next: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  start: { minHeight: 60, borderRadius: 30, paddingHorizontal: 26, flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8, shadowOpacity: 0.35, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  startText: { fontFamily: fonts.bold, fontSize: 16 },
  signIn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingBottom: 10, paddingTop: 6 },
  signInPrompt: { fontFamily: fonts.regular, fontSize: 14 },
  signInHit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  signInLink: { fontFamily: fonts.bold, fontSize: 14 },

  sceneBox: { width: 300, height: 300, alignItems: 'center', justifyContent: 'center' },
  disc: { position: 'absolute', width: 280, height: 280, borderRadius: 140 },

  bubble: { position: 'absolute', top: 18, left: 4, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, ...lift, shadowOpacity: 0.18 },
  bubbleText: { fontFamily: fonts.semibold, fontSize: 14 },
  bubbleTail: { position: 'absolute', bottom: -9, left: 26, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  micWrap: { width: 170, height: 170, alignItems: 'center', justifyContent: 'center', marginTop: -10 },
  micRing: { position: 'absolute', borderRadius: 999, borderWidth: 2 },
  mic: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  txCard: { position: 'absolute', bottom: 14, left: 6, right: 6, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.card, padding: 12, ...lift },
  txText: { flex: 1, gap: 1 },
  txTitle: { fontFamily: fonts.bold, fontSize: 14 },
  txMeta: { fontFamily: fonts.semibold, fontSize: 11.5 },
  txAmount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },

  receiptWrap: { alignItems: 'center', transform: [{ rotate: '-4deg' }] },
  receipt: { width: 176, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 12, gap: 9, borderTopLeftRadius: 6, borderTopRightRadius: 6, overflow: 'hidden', ...lift },
  store: { fontFamily: fonts.display, fontSize: 14, letterSpacing: 1.2, textAlign: 'center' },
  receiptDate: { fontFamily: fonts.medium, fontSize: 10, textAlign: 'center', marginTop: -6, marginBottom: 2 },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  receiptBar: { height: 7, borderRadius: 4 },
  rule: { borderTopWidth: 1.5, borderStyle: 'dashed', marginVertical: 2 },
  totalLabel: { fontFamily: fonts.display, fontSize: 13 },
  totalValue: { fontFamily: fonts.display, fontSize: 15, fontVariant: ['tabular-nums'] },
  scan: { position: 'absolute', left: 0, right: 0, top: 74, height: 2.5, opacity: 0.85 },
  corner: { position: 'absolute', width: 26, height: 26, borderColor: 'transparent' },
  tl: { top: -14, left: -14, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 },
  tr: { top: -14, right: -14, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 },
  bl: { bottom: -6, left: -14, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 },
  br: { bottom: -6, right: -14, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 },
  readPill: { position: 'absolute', bottom: 26, right: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.chip, paddingHorizontal: 12, paddingVertical: 8, ...lift, shadowColor: '#065F46', shadowOpacity: 0.3 },
  readText: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 13 },

  miniCard: { width: 250, marginTop: -40 },
  miniLabel: { fontFamily: fonts.medium, fontSize: 12.5 },
  walletRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  walletChip: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: radius.chip, paddingHorizontal: 10, paddingVertical: 6 },
  walletName: { fontFamily: fonts.semibold, fontSize: 11.5 },
  chartCard: { position: 'absolute', bottom: 6, right: 0, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.card, padding: 12, width: 220, ...lift },
  legend: { flex: 1, gap: 5 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { flex: 1, fontFamily: fonts.medium, fontSize: 11.5 },
  legendValue: { fontFamily: fonts.bold, fontSize: 11.5, fontVariant: ['tabular-nums'] },
});
