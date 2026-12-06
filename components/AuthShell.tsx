import { forwardRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius, size } from '../constants/type';
import { LogoMark } from './Logo';

/**
 * Auth frame: an indigo hero carries the mark, the title and an optional back button; the form
 * rides up over it on a rounded sheet. Phone-only layout.
 */
export function AuthShell({ title, subtitle, children, footer, onBack, backLabel = 'Kembali' }: {
  title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; onBack?: () => void; backLabel?: string;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgPrimary }]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" bounces={false} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
          <LinearGradient colors={colors.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 14 }]}>
            <View style={styles.rings} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Svg width={260} height={260} viewBox="0 0 260 260">
                <Circle cx={170} cy={90} r={100} fill="#FFFFFF" opacity={0.07} />
                <Circle cx={220} cy={40} r={64} fill="#FFFFFF" opacity={0.08} />
              </Svg>
            </View>
            <View style={styles.heroTop}>
              {onBack ? (
                <Pressable accessibilityRole="button" accessibilityLabel={backLabel} onPress={onBack} hitSlop={6}
                  style={({ pressed }) => [styles.heroBack, { backgroundColor: pressed ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.16)' }]}>
                  <ArrowLeft size={20} color={colors.noteInk} />
                </Pressable>
              ) : (
                <View style={styles.brandRow}>
                  <View style={styles.logoTile}><LogoMark size={30} color={colors.gradient[0]} ground="#FFFFFF" coinInk="#FFFFFF" legend={false} /></View>
                  <Text style={[styles.brandName, { color: colors.noteInk }]}>UangQ</Text>
                </View>
              )}
            </View>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.noteInk }]}>{title}</Text>
            {!!subtitle && <Text style={[styles.subtitle, { color: colors.noteSoft }]}>{subtitle}</Text>}
          </LinearGradient>
          <View style={[styles.sheet, { backgroundColor: colors.bgPrimary, paddingBottom: insets.bottom + 28 }]}>
            {children}
            {footer}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export const Field = forwardRef<TextInput, TextInputProps & { label: string; hint?: string; error?: boolean; trailing?: ReactNode; icon?: LucideIcon }>(
  function Field({ label, hint, error, trailing, icon: Icon, style, ...input }, ref) {
    const { colors } = useTheme();
    const [focused, setFocused] = useState(false);
    const [secretVisible, setSecretVisible] = useState(false);
    const secret = !!input.secureTextEntry;
    return (
      <View style={styles.field}>
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>{label}</Text>
          {trailing}
        </View>
        <View style={[styles.inputWrap, {
          backgroundColor: colors.bgInput,
          borderColor: error ? colors.red : focused ? colors.accent : colors.border,
          borderWidth: focused || error ? 2 : 1,
        }]}>
          {Icon && <View style={styles.lead}><Icon size={19} color={focused ? colors.accent : colors.textMuted} /></View>}
          <TextInput
            ref={ref}
            accessibilityLabel={label}
            placeholderTextColor={colors.textMuted}
            {...input}
            secureTextEntry={secret && !secretVisible}
            onFocus={(event) => { setFocused(true); input.onFocus?.(event); }}
            onBlur={(event) => { setFocused(false); input.onBlur?.(event); }}
            style={[styles.input, Icon && styles.inputLed, { color: colors.textPrimary }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null, style]}
          />
          {secret && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={secretVisible ? 'Sembunyikan password' : 'Tampilkan password'}
              onPress={() => setSecretVisible(!secretVisible)}
              style={styles.reveal}
            >
              {secretVisible ? <EyeOff size={19} color={colors.textSecondary} /> : <Eye size={19} color={colors.textSecondary} />}
            </Pressable>
          )}
        </View>
        {!!hint && <Text style={[styles.hint, { color: colors.textSecondary }]}>{hint}</Text>}
      </View>
    );
  },
);

/** Google's "G" mark, used as Google's branding guidelines describe for sign-in buttons. */
function GoogleG({ size: s = 18 }: { size?: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={s} height={s} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
    </View>
  );
}

export function GoogleButton({ onPress, busy, disabled }: { onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Masuk dengan Google"
      accessibilityState={{ busy: !!busy, disabled: !!(disabled || busy) }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.google, {
        backgroundColor: colors.dark ? '#131314' : '#FFFFFF',
        borderColor: colors.dark ? '#8E918F' : hovered ? colors.textMuted : '#747775',
        opacity: disabled ? 0.5 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      }]}
    >
      {busy ? <ActivityIndicator color={colors.dark ? '#E3E3E3' : '#1F1F1F'} /> : <GoogleG />}
      <Text style={[styles.googleText, { color: colors.dark ? '#E3E3E3' : '#1F1F1F' }]}>{busy ? 'Membuka Google…' : 'Lanjutkan dengan Google'}</Text>
    </Pressable>
  );
}

export function OrDivider() {
  const { colors } = useTheme();
  return (
    <View style={styles.divider} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
      <Text style={[styles.or, { color: colors.textSecondary }]}>atau</Text>
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
    </View>
  );
}

export function AuthLink({ prompt, action, onPress, disabled }: { prompt: string; action: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.linkRow}>
      <Text style={[styles.linkPrompt, { color: colors.textSecondary }]}>{prompt}</Text>
      <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} hitSlop={8} style={styles.linkHit}>
        <Text style={[styles.link, { color: colors.accent }]}>{action}</Text>
      </Pressable>
    </View>
  );
}


const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  hero: { paddingHorizontal: 22, paddingBottom: 58, gap: 8, overflow: 'hidden' },
  rings: { position: 'absolute', right: -60, top: -40, pointerEvents: 'none' },
  heroTop: { minHeight: 44, flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  heroBack: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoTile: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  brandName: { fontFamily: fonts.display, fontSize: 19, letterSpacing: -0.4 },
  title: { fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.9, lineHeight: 36 },
  subtitle: { fontFamily: fonts.medium, fontSize: size.body, lineHeight: 22, maxWidth: 340 },
  sheet: { flexGrow: 1, marginTop: -30, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingHorizontal: 20, paddingTop: 26, gap: 16 },
  field: { gap: 7 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 22 },
  label: { fontFamily: fonts.semibold, fontSize: size.small },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.control, minHeight: 54 },
  input: { flex: 1, minWidth: 0, fontFamily: fonts.medium, fontSize: 16, paddingHorizontal: 16, paddingVertical: 12 },
  inputLed: { paddingLeft: 4 },
  lead: { paddingLeft: 15, justifyContent: 'center' },
  reveal: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  hint: { fontFamily: fonts.regular, fontSize: size.caption, lineHeight: 17 },
  google: { minHeight: 52, borderRadius: radius.control, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 16 },
  googleText: { fontFamily: fonts.semibold, fontSize: 15 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  or: { fontFamily: fonts.regular, fontSize: size.caption },
  linkRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', marginTop: 8 },
  linkPrompt: { fontFamily: fonts.regular, fontSize: 14 },
  linkHit: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  link: { fontFamily: fonts.semibold, fontSize: 14 },
});

/** Three-step meter under a new password: length first, then a mix of letters and digits or symbols. */
export function PasswordStrength({ value }: { value: string }) {
  const { colors } = useTheme();
  if (!value) return null;
  const mixed = /[a-z]/i.test(value) && /[^a-z]/i.test(value);
  const score = value.length < 6 ? 1 : value.length >= 10 && mixed ? 3 : mixed || value.length >= 10 ? 2 : 1;
  const [label, tone] = score === 1 ? ['Lemah', colors.red] : score === 2 ? ['Cukup', '#CA8A04'] : ['Kuat', colors.green];
  return (
    <View style={strength.row} accessible accessibilityLabel={`Kekuatan kata sandi: ${label}`} accessibilityLiveRegion="polite">
      {[1, 2, 3].map((step) => <View key={step} style={[strength.bar, { backgroundColor: step <= score ? tone : colors.border }]} />)}
      <Text style={[strength.label, { color: tone }]}>{label}</Text>
    </View>
  );
}

const strength = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: -6 },
  bar: { flex: 1, height: 5, borderRadius: 3 },
  label: { fontFamily: fonts.bold, fontSize: size.caption, minWidth: 44, textAlign: 'right' },
});
