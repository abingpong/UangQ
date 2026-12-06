import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import AppNavigator from './navigation/AppNavigator';
import { View, StyleSheet, Platform } from 'react-native';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  return (
    <ThemeProvider>
      <AppFrame fontsReady={fontsLoaded || !!fontError} />
    </ThemeProvider>
  );
}

// Browser chrome the app did not draw still carries the palette: selection, caret, and no second
// password-reveal eye next to the one the field already has (Edge adds its own).
if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('uangq-web-chrome')) {
  const style = document.createElement('style');
  style.id = 'uangq-web-chrome';
  style.textContent = [
    'input::-ms-reveal, input::-ms-clear { display: none; }',
    '::selection { background: rgba(91, 71, 224, 0.28); }',
    'input, textarea { caret-color: #5B47E0; }',
    '* { -webkit-tap-highlight-color: transparent; }',
  ].join(' ');
  document.head.appendChild(style);
}

function AppFrame({ fontsReady }: { fontsReady: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.webWrapper, { backgroundColor: colors.bgPrimary }]}>
      <View style={[styles.appContainer, { backgroundColor: colors.bgPrimary }]}>
        <SafeAreaProvider>
          <AuthProvider>
            <AppNavigator fontsReady={fontsReady} />
            <StatusBar style={colors.dark ? 'light' : 'dark'} />
          </AuthProvider>
        </SafeAreaProvider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  webWrapper: {
    flex: 1,
    alignItems: 'center',
  },
  appContainer: {
    flex: 1,
    width: '100%',
    // Phone-only: on a desktop browser the app stays a phone-width column.
    maxWidth: Platform.OS === 'web' ? 440 : '100%',
    overflow: 'hidden',
  },
});
