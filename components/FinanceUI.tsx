import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, ArrowLeft } from 'lucide-react-native';
import { SketchFrame, SketchSquiggle } from './SketchFrame';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import type { ThemeColors } from '../context/ThemeContext';
import { fonts, radius, size } from '../constants/type';
import type { StyleProp, ViewStyle } from 'react-native';

interface ActionProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  size?: 'md' | 'sm';
  icon?: ReactNode;
  accessibilityHint?: string;
}

const webFocus = Platform.OS === 'web' ? { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 } as const : {};

/** Web-only hard shadow styling matching Cartoon and Hand-drawn themes. */
export function surfaceWebStyle(colors: ThemeColors): ViewStyle | null {
  if (Platform.OS !== 'web') return null;
  if (colors.hardShadow) {
    const { offset, color } = colors.hardShadow;
    return {
      boxShadow: `${offset}px ${offset}px 0px ${color}`,
    } as unknown as ViewStyle;
  }
  return null;
}

export function ActionButton({ label, onPress, disabled, variant = 'primary', size: buttonSize = 'md', icon, accessibilityHint }: ActionProps) {
  const { colors } = useTheme();
  const filled = variant === 'primary';
  const small = buttonSize === 'sm';
  const foreground = filled ? colors.onAccent : variant === 'danger' ? colors.red : variant === 'quiet' ? colors.accent : colors.textPrimary;
  const controlBorderColor = colors.hardShadow
    ? colors.surfaceBorder
    : filled
      ? colors.accent
      : variant === 'quiet'
        ? 'transparent'
        : variant === 'danger'
          ? colors.red
          : colors.border;
  const controlBorderWidth = variant === 'quiet'
    ? 0
    : Math.max(1, colors.surfaceBorderWidth > 0 ? Math.min(2, colors.surfaceBorderWidth) : 1);
  const hardWebShadow = Platform.OS === 'web' && colors.hardShadow && variant !== 'quiet'
    ? ({ boxShadow: `${Math.max(2, colors.hardShadow.offset - 1)}px ${Math.max(2, colors.hardShadow.offset - 1)}px 0px ${colors.hardShadow.color}` } as unknown as ViewStyle)
    : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      hitSlop={small ? 4 : undefined}
      onPress={onPress}
      style={({ pressed, hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [
        styles.action,
        small && styles.actionSm,
        {
          borderRadius: colors.controlRadius,
          backgroundColor: filled ? colors.accent : variant === 'quiet' ? 'transparent' : pressed || hovered ? colors.bgInput : colors.bgCard,
          borderColor: controlBorderColor,
          borderWidth: controlBorderWidth,
          borderStyle: colors.surfaceBorderStyle,
          opacity: disabled ? 0.5 : 1,
          shadowColor: colors.accent,
          shadowOpacity: filled && !disabled && !colors.dark && !colors.hardShadow ? 0.24 : 0,
          transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
        },
        hardWebShadow,
        focused ? [webFocus, { outlineColor: colors.accent }] : null,
      ]}
    >
      {icon}
      <Text style={[styles.actionText, small && styles.actionTextSm, { color: foreground, fontFamily: colors.fontBold }]}>{label}</Text>
    </Pressable>
  );
}

export function ScreenHeader({ title, onBack, action }: { title: string; onBack?: () => void; action?: ReactNode }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  return (
    <View style={[styles.header, { backgroundColor: colors.bgScreen }]}>
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common_back')}
          hitSlop={6}
          onPress={onBack}
          style={({ pressed }) => [
            styles.back,
            {
              backgroundColor: pressed ? colors.bgInput : colors.bgCard,
              borderColor: colors.surfaceBorderWidth > 0 ? colors.surfaceBorder : colors.border,
              borderWidth: Math.max(1, colors.surfaceBorderWidth > 0 ? Math.min(2, colors.surfaceBorderWidth) : 1),
              borderStyle: colors.surfaceBorderStyle,
            },
            surfaceWebStyle(colors),
          ]}
        >
          <ArrowLeft color={colors.textPrimary} size={18} />
        </Pressable>
      ) : null}
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.heading, { color: colors.textPrimary, fontFamily: colors.fontDisplay }]}>{title}</Text>
      {action}
    </View>
  );
}

export function Choice({ label, selected, onPress, disabled, swatch, leading }: {
  label: string; selected: boolean; onPress: () => void; disabled?: boolean; swatch?: string; leading?: ReactNode;
}) {
  const { colors } = useTheme();
  const outlineWidth = colors.surfaceBorderWidth >= 2 ? 2 : 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
      aria-pressed={selected}
      onPress={onPress}
      disabled={disabled}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.choice, leading ? styles.choiceLeading : null, {
        backgroundColor: selected ? colors.accent : colors.bgCard,
        borderColor: colors.surfaceBorderWidth >= 2
          ? colors.surfaceBorder
          : selected || hovered
            ? colors.accent
            : colors.border,
        borderWidth: outlineWidth,
        borderStyle: colors.surfaceBorderStyle,
        opacity: disabled ? 0.5 : 1,
      }]}
    >
      {leading}
      {!leading && !!swatch && <View style={[styles.swatch, { backgroundColor: swatch, borderColor: selected ? colors.onAccent : 'transparent' }]} />}
      <Text style={[styles.choiceText, { color: selected ? colors.onAccent : colors.textPrimary, fontFamily: colors.fontSemibold }]}>{label}</Text>
    </Pressable>
  );
}

export function InlineNotice({ message, onRetry, tone = 'error' }: { message: string; onRetry?: () => void; tone?: 'error' | 'info' }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const error = tone === 'error';
  return (
    <View style={[
      styles.notice,
      {
        backgroundColor: error ? colors.redBg : colors.accentSoft,
        borderRadius: colors.controlRadius,
        borderWidth: colors.surfaceBorderWidth >= 2 ? 2 : 0,
        borderColor: colors.surfaceBorder,
      },
    ]}
    >
      <View style={styles.noticeRow}>
        {error && <AlertCircle size={18} color={colors.red} />}
        <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.noticeText, { color: colors.textPrimary, fontFamily: colors.fontBody }]}>{message}</Text>
      </View>
      {onRetry && <ActionButton label={t('common_retry')} onPress={onRetry} variant="secondary" />}
    </View>
  );
}

/** Section title row: heading on the left, an optional text action on the right. */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>{title}</Text>
      {!!action && onAction && (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10} style={styles.sectionAction}>
          <Text style={[styles.sectionActionText, { color: colors.accent, fontFamily: colors.fontSemibold }]}>{action}</Text>
          {colors.sketchInk && <SketchSquiggle color={colors.ink} />}
        </Pressable>
      )}
    </View>
  );
}

/**
 * Grouped surface container adapting cleanly across Classic, Glassmorphism, Liquid Glass,
 * Hand-drawn ink sketch cards, and Cartoon ink-outlined offset cards.
 */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { colors } = useTheme();
  const borderBox: ViewStyle = {
    backgroundColor: colors.bgCard,
    borderRadius: colors.cardRadius,
    borderWidth: colors.sketchInk ? 0 : colors.surfaceBorderWidth,
    borderColor: colors.surfaceBorder,
    borderStyle: colors.surfaceBorderStyle,
    shadowColor: colors.shadow,
    shadowOpacity: colors.dark || colors.hardShadow ? 0 : 0.06,
    elevation: colors.hardShadow ? 0 : 2,
    overflow: 'hidden',
  };

  const inner = (
    <>
      {children}
      {colors.sketchInk && <SketchFrame color={colors.surfaceBorder} strokeWidth={colors.surfaceBorderWidth} />}
    </>
  );

  // Native platforms lack CSS multi-layer box-shadow, so render a crisp offset ink plate behind Cartoon/Sketch cards.
  if (Platform.OS !== 'web' && colors.hardShadow) {
    const { offset, color } = colors.hardShadow;
    return (
      <View style={styles.hardWrap}>
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: color,
              borderRadius: colors.cardRadius,
              transform: [{ translateX: offset }, { translateY: offset }],
            },
          ]}
        />
        <View style={[styles.card, padded && styles.cardPadded, borderBox, style]}>
          {inner}
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.card, padded && styles.cardPadded, borderBox, surfaceWebStyle(colors), style]}>
      {inner}
    </View>
  );
}

export function ConfirmDialog({ title, message, action, busy, onConfirm, onCancel, onHardwareBack }: {
  title: string; message: string; action: string; busy?: boolean; onConfirm: () => void; onCancel: () => void; onHardwareBack?: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) (onHardwareBack ?? onCancel)(); }}>
      <View style={styles.overlay}>
        <View
          accessibilityViewIsModal
          style={[
            styles.dialog,
            {
              backgroundColor: colors.bgModal,
              borderRadius: colors.cardRadius + 4,
              borderWidth: colors.surfaceBorderWidth,
              borderColor: colors.surfaceBorder,
              borderStyle: colors.surfaceBorderStyle,
            },
            surfaceWebStyle(colors),
          ]}
        >
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.textPrimary, fontFamily: colors.fontDisplay, flex: 0 }]}>{title}</Text>
          <Text style={[styles.body, { color: colors.textSecondary, fontFamily: colors.fontBody }]}>{message}</Text>
          <View style={styles.dialogActions}>
            <ActionButton size="sm" label={t('common_cancel')} onPress={onCancel} disabled={busy} variant="secondary" />
            <ActionButton size="sm" label={busy ? t('common_processing') : action} onPress={onConfirm} disabled={busy} variant="danger" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export const financeStyles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 24, gap: 12, width: '100%', alignSelf: 'center' },
  input: { minHeight: 44, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 13, paddingVertical: 9, fontSize: 15, fontFamily: fonts.medium },
  label: { fontSize: size.small, fontFamily: fonts.semibold },
  field: { gap: 5 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  muted: { fontSize: 12.5, lineHeight: 17.5, fontFamily: fonts.regular },
  amount: { fontFamily: fonts.mono, fontVariant: ['tabular-nums'] },
});

const styles = StyleSheet.create({
  action: { minHeight: 44, paddingVertical: 10, paddingHorizontal: 16, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', gap: 7, alignItems: 'center', justifyContent: 'center', shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  actionSm: { minHeight: 40, paddingVertical: 8, paddingHorizontal: 13, gap: 5 },
  actionText: { fontSize: 14.5, fontFamily: fonts.bold },
  actionTextSm: { fontSize: 13 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 4, paddingBottom: 6, gap: 10, minHeight: 48 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, fontSize: 18.5, fontFamily: fonts.display, letterSpacing: -0.4 },
  choice: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.chip, borderWidth: 1 },
  choiceLeading: { paddingLeft: 8 },
  choiceText: { fontSize: 13, fontFamily: fonts.semibold },
  hardWrap: { position: 'relative' },
  card: { borderRadius: radius.card, shadowRadius: 16, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  cardPadded: { padding: 13 },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5 },
  notice: { alignItems: 'flex-start', padding: 12, gap: 8, borderRadius: radius.control },
  noticeRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  noticeText: { flex: 1, fontFamily: fonts.regular, fontSize: 13.5, lineHeight: 19 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15.5, letterSpacing: -0.2 },
  sectionAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  sectionActionText: { fontFamily: fonts.semibold, fontSize: 13 },
  overlay: { flex: 1, backgroundColor: 'rgba(14,12,40,0.5)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  dialog: { width: '100%', maxWidth: 340, padding: 18, gap: 10, borderRadius: radius.sheet - 4, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  dialogActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end', marginTop: 2 },
});
