import { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CircleCheck, Info, TriangleAlert } from 'lucide-react-native';
import { surfaceWebStyle } from './FinanceUI';
import { useReduceMotion } from './RevealMotion';
import { SketchFrame } from './SketchFrame';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

const NATIVE_DRIVER = Platform.OS !== 'web';

/** Non-blocking floating confirmation toast rendered cleanly at the top of the app frame. */
export default function ToastBanner() {
  const { toast, hideToast } = useToast();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!toast) return;
    if (reduceMotion) {
      slide.setValue(1);
      return;
    }
    slide.setValue(0);
    Animated.spring(slide, {
      toValue: 1,
      damping: 16,
      stiffness: 230,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [toast?.id, reduceMotion, slide]);

  if (!toast) return null;

  const isError = toast.tone === 'error';
  const isSuccess = toast.tone === 'success';
  const Icon = isError ? TriangleAlert : isSuccess ? CircleCheck : Info;
  const iconColor = isError ? colors.red : isSuccess ? colors.green : colors.accent;
  const iconBg = isError ? colors.redBg : isSuccess ? colors.greenBg : colors.accentSoft;

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: Math.max(insets.top, 10) + 6 }]}>
      <Animated.View
        style={{
          opacity: slide,
          transform: [
            { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) },
            { scale: slide.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
          ],
        }}
      >
        <Pressable
          accessibilityRole="alert"
          onPress={hideToast}
          style={[
            styles.pill,
            {
              backgroundColor: colors.bgModal,
              borderRadius: colors.cardRadius,
              borderColor: colors.sketchInk ? colors.ink : colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border,
              borderWidth: colors.sketchInk ? 0 : Math.max(1, colors.surfaceBorderWidth),
              shadowColor: colors.shadow,
            },
            surfaceWebStyle(colors),
          ]}
        >
          <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
            <Icon size={17} color={iconColor} strokeWidth={2.4} />
          </View>
          <Text numberOfLines={2} style={[styles.text, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
            {toast.message}
          </Text>
          {colors.sketchInk && <SketchFrame color={colors.surfaceBorder} strokeWidth={colors.surfaceBorderWidth} />}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 1200,
    alignItems: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: 400,
    overflow: 'hidden',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 13.5,
    lineHeight: 18,
    flexShrink: 1,
  },
});
