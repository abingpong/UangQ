import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Camera, ImageUp, Mic, PenLine, Plus } from 'lucide-react-native';
import { fonts, radius } from '../constants/type';
import { useLanguage } from '../context/LanguageContext';
import type { TranslationKey } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { tapLight } from '../lib/haptics';
import type { CaptureChoice } from './CaptureSheet';

interface BranchSpec {
  choice: CaptureChoice;
  key: TranslationKey;
  dx: number;
  dy: number;
  size: number;
}

// Rekam suara sits in the middle (dx = 0, highest arc); Nota on the left; Tulis manual on the right.
const BRANCHES: readonly BranchSpec[] = [
  { choice: 'receipt', key: 'capture_receipt', dx: -98, dy: -66, size: 54 },
  { choice: 'voice', key: 'capture_voice', dx: 0, dy: -116, size: 60 },
  { choice: 'manual', key: 'capture_manual', dx: 98, dy: -66, size: 54 },
];

const CANVAS_W = 280;
const CANVAS_H = 180;
const ORIGIN_X = CANVAS_W / 2;
const ORIGIN_Y = CANVAS_H - 28;

/**
 * Radial branching capture menu fanning upward from the centre "+" button:
 * Nota (left), Rekam suara (centre highlight), Tulis manual (right).
 */
export default function CaptureFan({ visible, onClose, onChoose }: {
  visible: boolean;
  onClose: () => void;
  onChoose: (choice: CaptureChoice) => void;
}) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const [rendered, setRendered] = useState(visible);
  const [reduceMotion, setReduceMotion] = useState(false);

  const backdrop = useRef(new Animated.Value(0)).current;
  const branches = useRef(BRANCHES.map(() => new Animated.Value(0))).current;
  const closeSpin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    if (visible) {
      setRendered(true);
      if (reduceMotion) {
        backdrop.setValue(1);
        closeSpin.setValue(1);
        branches.forEach((v) => v.setValue(1));
        return;
      }
      backdrop.setValue(0);
      closeSpin.setValue(0);
      branches.forEach((v) => v.setValue(0));
      Animated.parallel([
        Animated.timing(backdrop, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: useNative }),
        Animated.spring(closeSpin, { toValue: 1, damping: 14, stiffness: 210, useNativeDriver: useNative }),
        Animated.stagger(
          45,
          branches.map((v) => Animated.spring(v, { toValue: 1, damping: 13, stiffness: 195, mass: 0.85, useNativeDriver: useNative })),
        ),
      ]).start();
      return;
    }

    if (!rendered) return;
    if (reduceMotion) {
      backdrop.setValue(0);
      closeSpin.setValue(0);
      branches.forEach((v) => v.setValue(0));
      setRendered(false);
      return;
    }
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: 160, easing: Easing.in(Easing.cubic), useNativeDriver: useNative }),
      Animated.timing(closeSpin, { toValue: 0, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: useNative }),
      ...branches.map((v) => Animated.timing(v, { toValue: 0, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: useNative })),
    ]).start(({ finished }) => {
      if (finished) setRendered(false);
    });
  }, [visible, reduceMotion, rendered, backdrop, closeSpin, branches]);

  if (!rendered) return null;

  const bottomPad = Math.max(insets.bottom, Platform.OS === 'web' ? 10 : 8);
  // Aligns ORIGIN_Y (28px from bottom of stage) with the elevated 44x44 centre notch bubble (bottomPad + 58px).
  const anchorBottom = bottomPad + 30;

  return (
    <View style={styles.overlay} pointerEvents={visible ? 'auto' : 'none'} accessibilityViewIsModal>
      <Animated.View style={[styles.scrim, { opacity: backdrop }]}>
        <Pressable accessibilityLabel="Tutup pilihan catat" style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <View style={[styles.fanStage, { bottom: anchorBottom }]} pointerEvents="box-none">
        {/* Subtle curved branch lines connecting the "+" button to each option */}
        <Animated.View style={[styles.svgLayer, { opacity: backdrop }]} pointerEvents="none">
          <Svg width={CANVAS_W} height={CANVAS_H}>
            {BRANCHES.map((branch) => {
              const tx = ORIGIN_X + branch.dx;
              const ty = ORIGIN_Y + branch.dy;
              const ctrlX = ORIGIN_X + branch.dx * 0.45;
              const ctrlY = ORIGIN_Y + branch.dy * 0.85;
              return (
                <Path
                  key={branch.choice}
                  d={`M${ORIGIN_X} ${ORIGIN_Y} Q${ctrlX} ${ctrlY}, ${tx} ${ty}`}
                  stroke="rgba(255, 255, 255, 0.34)"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  fill="none"
                />
              );
            })}
          </Svg>
        </Animated.View>

        {/* Branching options */}
        {BRANCHES.map((branch, idx) => {
          const anim = branches[idx];
          const translateX = anim.interpolate({ inputRange: [0, 1], outputRange: [0, branch.dx] });
          const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, branch.dy] });
          const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });
          const opacity = anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.9, 1] });

          const isVoice = branch.choice === 'voice';
          const isReceipt = branch.choice === 'receipt';

          return (
            <Animated.View
              key={branch.choice}
              style={[
                styles.branchNode,
                {
                  left: ORIGIN_X - 46,
                  top: ORIGIN_Y - branch.size / 2,
                  opacity,
                  transform: [{ translateX }, { translateY }, { scale }],
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(branch.key)}
                onPress={() => { tapLight(); onChoose(branch.choice); }}
                style={({ pressed }) => [
                  styles.branchTouch,
                  { transform: [{ scale: pressed ? 0.92 : 1 }] },
                ]}
              >
                {isVoice ? (
                  <LinearGradient
                    colors={[colors.gradient[0], colors.gradient[2]]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.circle,
                      styles.voiceShadow,
                      { width: branch.size, height: branch.size, borderRadius: branch.size / 2, shadowColor: colors.accent },
                    ]}
                  >
                    <Mic size={26} color="#FFFFFF" strokeWidth={2.3} />
                  </LinearGradient>
                ) : isReceipt ? (
                  <LinearGradient
                    colors={['#047857', '#0F766E']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.circle,
                      styles.receiptShadow,
                      { width: branch.size, height: branch.size, borderRadius: branch.size / 2 },
                    ]}
                  >
                    <Camera size={23} color="#FFFFFF" strokeWidth={2.2} />
                  </LinearGradient>
                ) : (
                  <View
                    style={[
                      styles.circle,
                      styles.manualCircle,
                      {
                        width: branch.size,
                        height: branch.size,
                        borderRadius: branch.size / 2,
                        backgroundColor: colors.bgCardSolid,
                        borderColor: colors.accent,
                      },
                    ]}
                  >
                    <PenLine size={22} color={colors.accent} strokeWidth={2.2} />
                  </View>
                )}
                <View style={[styles.labelPill, { backgroundColor: colors.bgModal, borderColor: colors.border }]}>
                  <Text numberOfLines={1} style={[styles.labelText, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                    {t(branch.key)}
                  </Text>
                </View>
              </Pressable>
            </Animated.View>
          );
        })}

        {/* Compact quick pill for Galeri without cluttering the 3 primary branches */}
        <Animated.View
          style={[
            styles.galleryWrap,
            {
              opacity: backdrop,
              transform: [{ translateY: backdrop.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('qc_uploadGallery')}
            onPress={() => { tapLight(); onChoose('library'); }}
            style={({ pressed }) => [
              styles.galleryPill,
              {
                backgroundColor: pressed ? colors.accentSoft : colors.bgModal,
                borderColor: colors.border,
              },
            ]}
          >
            <ImageUp size={15} color={colors.accent} />
            <Text style={[styles.galleryText, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
              {t('qc_uploadGallery')}
            </Text>
          </Pressable>
        </Animated.View>

        {/* Centre close anchor ("×") sitting right over the elevated centre notch bubble */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tutup menu catat transaksi"
          onPress={onClose}
          style={({ pressed }) => [
            styles.anchorBtn,
            {
              left: ORIGIN_X - 22,
              top: ORIGIN_Y - 22,
              shadowColor: colors.accent,
              transform: [{ scale: pressed ? 0.92 : 1 }],
            },
          ]}
        >
          <LinearGradient
            colors={[colors.gradient[0], colors.gradient[2]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.anchorGrad}
          >
            <Animated.View
              style={{
                transform: [{ rotate: closeSpin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }],
              }}
            >
              <Plus size={24} color="#FFFFFF" strokeWidth={2.5} />
            </Animated.View>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 900,
    elevation: 24,
    alignItems: 'center',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(11, 10, 32, 0.52)',
  },
  fanStage: {
    position: 'absolute',
    width: CANVAS_W,
    height: CANVAS_H,
  },
  svgLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  branchNode: {
    position: 'absolute',
    width: 92,
    alignItems: 'center',
  },
  branchTouch: {
    alignItems: 'center',
    gap: 6,
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.85)',
  },
  voiceShadow: {
    shadowOpacity: 0.45,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  receiptShadow: {
    shadowColor: '#047857',
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  manualCircle: {
    borderWidth: 2,
    shadowColor: '#0E0C28',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  labelPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.chip,
    borderWidth: 1,
    shadowColor: '#0E0C28',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  labelText: {
    fontFamily: fonts.bold,
    fontSize: 12,
  },
  galleryWrap: {
    position: 'absolute',
    bottom: CANVAS_H + 4,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  galleryPill: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.chip,
    borderWidth: 1,
    shadowColor: '#0E0C28',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  galleryText: {
    fontSize: 12.5,
  },
  anchorBtn: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  anchorGrad: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
