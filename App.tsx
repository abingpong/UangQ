import { useEffect } from 'react';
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
import { LanguageProvider } from './context/LanguageContext';
import { PinLockProvider } from './context/PinLockContext';
import { ToastProvider } from './context/ToastContext';
import PinLockOverlay from './components/PinLockOverlay';
import { ThemeBackdrop } from './components/ThemeBackdrop';
import ToastBanner from './components/ToastBanner';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import AppNavigator from './navigation/AppNavigator';
import { View, StyleSheet, Platform, useWindowDimensions } from 'react-native';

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
