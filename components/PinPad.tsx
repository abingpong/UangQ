import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Delete } from 'lucide-react-native';
import { fonts } from '../constants/type';
import { useTheme } from '../context/ThemeContext';
import { PIN_LENGTH } from '../lib/moneyTools';

const NATIVE_DRIVER = Platform.OS !== 'web';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

/**
 * Six-dot PIN entry with an on-screen keypad (and the hardware keyboard on the web).
 * `onComplete` gets the six digits and returns an error message to show, or null when accepted.
 */
export default function PinPad({ title, subtitle, onComplete, disabled, notice, leftAction, children }: {
  title: string;
  subtitle?: string;
  onComplete: (pin: string) => Promise<string | null>;
  disabled?: boolean;
  /** Extra line under the dots, e.g. a lockout countdown. */
  notice?: string;
  /** Optional quick action rendered in the bottom-left keypad slot (e.g. biometric unlock). */
  leftAction?: {
    icon: React.ReactNode;
    label: string;
    onPress: () => void;
    disabled?: boolean;
  };
  children?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  const digitsRef = useRef('');
  const busyRef = useRef(false);
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;

  const reject = useCallback((message: string) => {
    setError(message);
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 60, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(shake, { toValue: -1, duration: 90, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(shake, { toValue: 1, duration: 90, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(shake, { toValue: 0, duration: 60, easing: Easing.linear, useNativeDriver: NATIVE_DRIVER }),
    ]).start();
  }, [shake]);

  const press = useCallback((key: string) => {
    if (busyRef.current || disabledRef.current) return;
    if (key === 'del') {
      digitsRef.current = digitsRef.current.slice(0, -1);
      setDigits(digitsRef.current);
      return;
    }
    if (digitsRef.current.length >= PIN_LENGTH) return;
    digitsRef.current += key;
    setDigits(digitsRef.current);
    setError('');
    if (digitsRef.current.length < PIN_LENGTH) return;

    const entered = digitsRef.current;
    busyRef.current = true;
    setBusy(true);
    completeRef.current(entered).then((message) => {
      if (message) reject(message);
    }).catch(() => reject('Terjadi kesalahan. Coba lagi.')).finally(() => {
      digitsRef.current = '';
      setDigits('');
      busyRef.current = false;
      setBusy(false);
    });
  }, [reject]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const active = document.activeElement as HTMLElement | null;
    active?.blur?.();
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key)) press(event.key);
      else if (event.key === 'Backspace') press('del');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [press]);

  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      {!!subtitle && <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text>}
      <Animated.View
        accessible
        accessibilityLabel={`${digits.length} dari ${PIN_LENGTH} angka terisi`}
        style={[styles.dots, { transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-10, 10] }) }] }]}
      >
        {Array.from({ length: PIN_LENGTH }, (_, index) => (
          <View
            key={index}
            style={[
              styles.dot,
              { borderColor: error ? colors.red : colors.accent },
              index < digits.length && { backgroundColor: error ? colors.red : colors.accent },
            ]}
          />
        ))}
      </Animated.View>
      <Text accessibilityLiveRegion="polite" style={[styles.message, { color: error ? colors.red : colors.textSecondary }]}>
        {error || notice || ' '}
      </Text>
      <View style={styles.pad}>
        {KEYS.map((key, index) => (
          key === '' ? (
            leftAction ? (
              <Pressable
                key={`action-${index}`}
                accessibilityRole="button"
                accessibilityLabel={leftAction.label}
                disabled={busy || disabled || leftAction.disabled}
                onPress={leftAction.onPress}
                style={({ pressed }) => [
                  styles.key,
                  {
                    backgroundColor: pressed ? colors.accentSoft : 'transparent',
                    opacity: busy || disabled || leftAction.disabled ? 0.5 : 1,
                  },
                ]}
              >
                {leftAction.icon}
              </Pressable>
            ) : (
              <View key={`gap-${index}`} style={styles.key} />
            )
          ) : (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={key === 'del' ? 'Hapus angka terakhir' : key}
              disabled={busy || disabled}
              onPress={() => press(key)}
              style={({ pressed }) => [
                styles.key,
                { backgroundColor: pressed ? colors.accentSoft : key === 'del' ? 'transparent' : colors.bgCard, opacity: busy || disabled ? 0.5 : 1 },
                key !== 'del' && { borderColor: colors.border, borderWidth: 1 },
              ]}
            >
              {key === 'del'
                ? <Delete size={22} color={colors.textSecondary} />
                : <Text style={[styles.keyText, { color: colors.textPrimary }]}>{key}</Text>}
            </Pressable>
          )
        ))}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 10, width: '100%' },
  title: { fontFamily: fonts.display, fontSize: 22, letterSpacing: -0.4, textAlign: 'center' },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  dots: { flexDirection: 'row', gap: 14, marginTop: 12 },
  dot: { width: 16, height: 16, borderRadius: 8, borderWidth: 2 },
  message: { fontFamily: fonts.medium, fontSize: 13, minHeight: 20, textAlign: 'center' },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', width: 252, gap: 12, marginTop: 6 },
  key: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: fonts.bold, fontSize: 26, fontVariant: ['tabular-nums'] },
});
