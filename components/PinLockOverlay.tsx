import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Fingerprint, LockKeyhole, ScanFace } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PinPad from './PinPad';
import { LogoMark } from './Logo';
import { fonts } from '../constants/type';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { usePinLock } from '../context/PinLockContext';
import { useTheme } from '../context/ThemeContext';
import { canUseBiometricUnlock } from '../lib/biometricsRules';

const NATIVE_DRIVER = Platform.OS !== 'web';

/** Covers the whole app while a saved PIN is waiting to be entered. */
export default function PinLockOverlay() {
  const { user, signOut } = useAuth();
  const { t } = useLanguage();
  const {
    ready,
    locked,
    waitMs,
    biometricAvailable,
    biometricKind,
    biometricEnabled,
    unlock,
    unlockWithBiometric,
    forgetPin,
  } = usePinLock();
  const { colors } = useTheme();
  const visible = !!user && (!ready || locked);
  const fade = useRef(new Animated.Value(0)).current;
  const [bioNotice, setBioNotice] = useState('');
  const autoPromptedRef = useRef(false);
  const bioBusyRef = useRef(false);
  const canBiometric = canUseBiometricUnlock({
    pinEnabled: true,
    biometricAvailable,
    biometricEnabled,
  });

  const triggerBiometric = useCallback(async () => {
    if (bioBusyRef.current) return;
    bioBusyRef.current = true;
    setBioNotice('');
    try {
      const result = await unlockWithBiometric({
        promptMessage: t('pin_biometricPrompt'),
        cancelLabel: t('pin_biometricCancel'),
        fallbackLabel: t('pin_biometricFallback'),
      });
      if (result === 'failed') {
        setBioNotice(t('pin_biometricRetry'));
      }
    } finally {
      bioBusyRef.current = false;
    }
  }, [unlockWithBiometric, t]);

  useEffect(() => {
    if (!visible) return;
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: NATIVE_DRIVER }).start();
  }, [visible, fade]);

  useEffect(() => {
    if (!locked) {
      autoPromptedRef.current = false;
      setBioNotice('');
      return;
    }
    if (visible && ready && canBiometric && waitMs <= 0 && !autoPromptedRef.current) {
      autoPromptedRef.current = true;
      void triggerBiometric();
    }
  }, [locked, visible, ready, canBiometric, waitMs, triggerBiometric]);

  if (!visible) return null;

  const seconds = Math.ceil(waitMs / 1000);
  const notice = waitMs > 0 ? `Terlalu banyak percobaan. Coba lagi dalam ${seconds} detik.` : (bioNotice || undefined);

  async function forgot() {
    await forgetPin();
    await signOut();
  }

  return (
    <Animated.View style={[styles.overlay, { backgroundColor: colors.bgPrimary, opacity: fade }]}>
      <SafeAreaView style={styles.safe}>
        {ready ? (
          <View style={styles.content}>
            <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
              <LockKeyhole size={26} color={colors.accent} />
            </View>
            <PinPad
              title="Masukkan PIN"
              subtitle="Data keuangan Anda dikunci. Masukkan 6 angka PIN untuk membuka UangQ."
              disabled={waitMs > 0}
              notice={notice}
              leftAction={canBiometric ? {
                icon: biometricKind === 'face'
                  ? <ScanFace size={24} color={colors.accent} />
                  : <Fingerprint size={24} color={colors.accent} />,
                label: t('pin_biometricButton'),
                onPress: () => { void triggerBiometric(); },
              } : undefined}
              onComplete={async (pin) => {
                const result = await unlock(pin);
                if (result === 'wrong') return 'PIN salah. Coba lagi.';
                if (result === 'locked') return 'Tunggu sebentar sebelum mencoba lagi.';
                return null;
              }}
            >
              <Pressable accessibilityRole="button" onPress={forgot} hitSlop={10} style={styles.forgot}>
                <Text style={[styles.forgotText, { color: colors.accent }]}>Lupa PIN? Keluar &amp; masuk ulang</Text>
              </Pressable>
            </PinPad>
          </View>
        ) : (
          <View style={styles.content}><LogoMark size={52} color={colors.accent} ground={colors.bgPrimary} coinInk={colors.onAccent} /></View>
        )}
      </SafeAreaView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000 },
  safe: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 14 },
  badge: { width: 60, height: 60, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  forgot: { marginTop: 14, minHeight: 44, justifyContent: 'center' },
  forgotText: { fontFamily: fonts.semibold, fontSize: 13.5 },
});
