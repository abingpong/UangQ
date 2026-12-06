import type { ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, ArrowLeft } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius, size } from '../constants/type';
import type { StyleProp, ViewStyle } from 'react-native';

interface ActionProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  icon?: ReactNode;
  accessibilityHint?: string;
}

const webFocus = Platform.OS === 'web' ? { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 } as const : {};

export function ActionButton({ label, onPress, disabled, variant = 'primary', icon, accessibilityHint }: ActionProps) {
  const { colors } = useTheme();
  const filled = variant === 'primary';
  const foreground = filled ? colors.onAccent : variant === 'danger' ? colors.red : variant === 'quiet' ? colors.accent : colors.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed, hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.action, {
        backgroundColor: filled ? colors.accent : variant === 'quiet' ? 'transparent' : pressed || hovered ? colors.bgInput : colors.bgCard,
        borderColor: filled ? colors.accent : variant === 'quiet' ? 'transparent' : variant === 'danger' ? colors.red : colors.border,
        opacity: disabled ? 0.5 : 1,
        shadowColor: colors.accent,
        shadowOpacity: filled && !disabled && !colors.dark ? 0.28 : 0,
        transform: [{ scale: pressed && !disabled ? 0.98 : 1 }],
      }, focused ? [webFocus, { outlineColor: colors.accent }] : null]}
    >
      {icon}
      <Text style={[styles.actionText, { color: foreground }]}>{label}</Text>
    </Pressable>
  );
}

export function ScreenHeader({ title, onBack, action }: { title: string; onBack?: () => void; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.header, { backgroundColor: colors.bgPrimary }]}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Kembali" onPress={onBack} style={({ pressed }) => [styles.back, { backgroundColor: pressed ? colors.bgInput : colors.bgCard, borderColor: colors.border }]}>
          <ArrowLeft color={colors.textPrimary} size={20} />
        </Pressable>
      ) : null}
      <Text accessibilityRole="header" numberOfLines={1} style={[styles.heading, { color: colors.textPrimary }]}>{title}</Text>
      {action}
    </View>
  );
}

export function Choice({ label, selected, onPress, disabled, swatch, leading }: {
  label: string; selected: boolean; onPress: () => void; disabled?: boolean; swatch?: string; leading?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !!disabled }}
      aria-pressed={selected}
      onPress={onPress}
      disabled={disabled}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.choice, leading ? styles.choiceLeading : null, {
        backgroundColor: selected ? colors.accent : colors.bgCard,
        borderColor: selected ? colors.accent : hovered ? colors.accent : colors.border,
        opacity: disabled ? 0.5 : 1,
      }]}
    >
      {leading}
      {!leading && !!swatch && <View style={[styles.swatch, { backgroundColor: swatch, borderColor: selected ? colors.onAccent : 'transparent' }]} />}
      <Text style={[styles.choiceText, { color: selected ? colors.onAccent : colors.textPrimary }]}>{label}</Text>
    </Pressable>
  );
}

export function InlineNotice({ message, onRetry, tone = 'error' }: { message: string; onRetry?: () => void; tone?: 'error' | 'info' }) {
  const { colors } = useTheme();
  const error = tone === 'error';
  return (
    <View style={[styles.notice, { backgroundColor: error ? colors.redBg : colors.accentSoft }]}>
      <View style={styles.noticeRow}>
        {error && <AlertCircle size={18} color={colors.red} />}
        <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={[styles.noticeText, { color: colors.textPrimary }]}>{message}</Text>
      </View>
      {onRetry && <ActionButton label="Coba lagi" onPress={onRetry} variant="secondary" />}
    </View>
  );
}

/** Section title row: heading on the left, an optional text action on the right. */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textPrimary }]}>{title}</Text>
      {!!action && onAction && (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={10} style={styles.sectionAction}>
          <Text style={[styles.sectionActionText, { color: colors.accent }]}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** The white rounded surface every grouped block sits on. Elevation is a soft shadow, never a border too. */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, padded && styles.cardPadded, { backgroundColor: colors.bgCard, shadowColor: colors.shadow, shadowOpacity: colors.dark ? 0 : 0.06 }, style]}>
      {children}
    </View>
  );
}

export function ConfirmDialog({ title, message, action, busy, onConfirm, onCancel }: {
  title: string; message: string; action: string; busy?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onCancel(); }}>
      <View style={styles.overlay}>
        <View accessibilityViewIsModal style={[styles.dialog, { backgroundColor: colors.bgModal }]}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.textPrimary, flex: 0 }]}>{title}</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{message}</Text>
          <View style={styles.dialogActions}>
            <ActionButton label="Batal" onPress={onCancel} disabled={busy} variant="secondary" />
            <ActionButton label={busy ? 'Memproses…' : action} onPress={onConfirm} disabled={busy} variant="danger" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export const financeStyles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 32, gap: 18, width: '100%', alignSelf: 'center' },
  input: { minHeight: 52, borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, fontFamily: fonts.medium },
  label: { fontSize: size.small, fontFamily: fonts.semibold },
  field: { gap: 7 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  muted: { fontSize: size.small, lineHeight: 19, fontFamily: fonts.regular },
  amount: { fontFamily: fonts.mono, fontVariant: ['tabular-nums'] },
});

const styles = StyleSheet.create({
  action: { minHeight: 50, paddingVertical: 12, paddingHorizontal: 20, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
  actionText: { fontSize: size.body, fontFamily: fonts.bold },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, gap: 12, minHeight: 60 },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, fontSize: size.title, fontFamily: fonts.display, letterSpacing: -0.4 },
  choice: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.chip, borderWidth: 1 },
  choiceLeading: { paddingLeft: 10 },
  choiceText: { fontSize: 14, fontFamily: fonts.semibold },
  card: { borderRadius: radius.card, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  cardPadded: { padding: 16 },
  swatch: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  notice: { alignItems: 'flex-start', padding: 14, gap: 10, borderRadius: radius.control },
  noticeRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  noticeText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 32 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 17, letterSpacing: -0.2 },
  sectionAction: { minHeight: 32, justifyContent: 'center' },
  sectionActionText: { fontFamily: fonts.semibold, fontSize: 14 },
  overlay: { flex: 1, backgroundColor: 'rgba(14,12,40,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 380, padding: 24, gap: 14, borderRadius: radius.sheet - 4, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  dialogActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'flex-end' },
});
