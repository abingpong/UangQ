import { useEffect, useRef } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { PatrickHand_400Regular } from '@expo-google-fonts/patrick-hand/400Regular';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { PinLockProvider } from './context/PinLockContext';
import { ToastProvider, useToast } from './context/ToastContext';
import PinLockOverlay from './components/PinLockOverlay';
import { ThemeBackdrop } from './components/ThemeBackdrop';
import ToastBanner from './components/ToastBanner';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import {
  applyNativeUpdate,
  checkAndFetchNativeUpdate,
  isNativeUpdateSupported,
  shouldThrottleUpdateCheck,
} from './lib/nativeUpdate';
import { isNewVersionAvailable } from './lib/webUpdate';
import AppNavigator from './navigation/AppNavigator';
import { AppState, View, StyleSheet, Platform, useWindowDimensions } from 'react-native';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    PatrickHand_400Regular,
  });
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AppFrame fontsReady={fontsLoaded || !!fontError} />
      </LanguageProvider>
    </ThemeProvider>
  );
}

// Browser chrome the app did not draw still carries the palette: selection, caret, and no second
// password-reveal eye next to the one the field already has (Edge adds its own).
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('uangq-web-chrome')) {
  const style = document.createElement('style');
  style.id = 'uangq-web-chrome';
  style.textContent = [
    'html, body, #root { margin: 0 !important; padding: 0 !important; width: 100% !important; height: 100% !important; overflow: hidden !important; scrollbar-gutter: auto !important; }',
    'input::-ms-reveal, input::-ms-clear { display: none; }',
    '* { -webkit-tap-highlight-color: transparent; scrollbar-width: none !important; -ms-overflow-style: none !important; }',
    '*::-webkit-scrollbar, html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; background: transparent !important; }',
  ].join(' ');
  document.head.appendChild(style);
}

function WebUpdateWatcher() {
  const { showToast } = useToast();
  const { t } = useLanguage();
  const notifiedRef = useRef(false);
  const lastCheckRef = useRef(0);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') return;

    const notify = () => {
      if (notifiedRef.current) return;
      notifiedRef.current = true;
      showToast(t('update_available'), 'info', {
        label: t('update_reload'),
        onPress: () => window.location.reload(),
      });
    };

    const script = document.querySelector('script[src*="/_expo/static/js/web/"]') as HTMLScriptElement | null;
    const currentSrc = script?.getAttribute('src') ?? null;

    const checkVersion = async () => {
      if (!currentSrc || notifiedRef.current) return;
      const now = Date.now();
      if (now - lastCheckRef.current < 300_000) return;
      lastCheckRef.current = now;
      try {
        const res = await fetch('/', { cache: 'no-store' });
        if (!res.ok) return;
        const html = await res.text();
        if (isNewVersionAvailable(currentSrc, html)) notify();
      } catch {
        // Offline or transient network error; skip silently.
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) notify();
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) notify();
          });
        });
      }).catch(() => {});
    }

    const timer = setTimeout(() => { void checkVersion(); }, 4000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkVersion();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [showToast, t]);

  return null;
}

function NativeUpdateWatcher() {
  const { showToast } = useToast();
  const { t } = useLanguage();
  const notifiedRef = useRef(false);
  const lastCheckRef = useRef(0);

  useEffect(() => {
    if (!isNativeUpdateSupported()) return;

    const runCheck = async () => {
      if (notifiedRef.current) return;
      const now = Date.now();
      if (shouldThrottleUpdateCheck(lastCheckRef.current, now)) return;
      lastCheckRef.current = now;
      const status = await checkAndFetchNativeUpdate();
      if (status === 'downloaded' && !notifiedRef.current) {
        notifiedRef.current = true;
        showToast(t('update_available'), 'info', {
          label: t('update_reload'),
          onPress: () => { void applyNativeUpdate(); },
        });
      }
    };

    const timer = setTimeout(() => { void runCheck(); }, 4000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void runCheck();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [showToast, t]);

  return null;
}

function AppFrame({ fontsReady }: { fontsReady: boolean }) {
  const { colors, themeStyle } = useTheme();
  const { width } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === 'web' && width >= 600;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.style.backgroundColor = colors.bgPrimary;
    document.body.style.backgroundColor = colors.bgPrimary;
    let tag = document.getElementById('uangq-dynamic-theme') as HTMLStyleElement | null;
    if (!tag) {
      tag = document.createElement('style');
      tag.id = 'uangq-dynamic-theme';
      document.head.appendChild(tag);
    }
    const fontRule = themeStyle === 'handwritten'
      ? "body, button, input, textarea { font-family: 'PatrickHand_400Regular', cursive, sans-serif; }"
      : '';
    tag.textContent = [
      `::selection { background: ${colors.accent}44; }`,
      `input, textarea { caret-color: ${colors.accent}; }`,
      fontRule,
    ].filter(Boolean).join(' ');
  }, [colors.accent, colors.bgPrimary, themeStyle]);

  return (
    <View style={[styles.webWrapper, { backgroundColor: colors.bgPrimary }]}>
      <View style={[styles.appContainer, { backgroundColor: colors.bgPrimary, maxWidth: isDesktopWeb ? 440 : '100%' }]}>
        <ThemeBackdrop />
        <SafeAreaProvider>
          <ToastProvider>
            <AuthProvider>
              <PinLockProvider>
                <AppNavigator fontsReady={fontsReady} />
                <PinLockOverlay />
                <ToastBanner />
                <WebUpdateWatcher />
                <NativeUpdateWatcher />
                <StatusBar style={colors.statusBarStyle} />
              </PinLockProvider>
            </AuthProvider>
          </ToastProvider>
        </SafeAreaProvider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  webWrapper: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    overflow: 'hidden',
  },
  appContainer: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
});
