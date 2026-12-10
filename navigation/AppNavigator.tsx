import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, Text, View } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../constants/type';
import { ConfirmDialog } from '../components/FinanceUI';
import { LogoMark } from '../components/Logo';
import { Splash } from '../components/Splash';
import { resolveHardwareBackAction } from '../lib/backNavigation';
import { firebaseConfigured } from '../lib/firebase';

import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import IntroScreen from '../screens/IntroScreen';
import SetupScreen from '../screens/SetupScreen';
import UpdatePasswordScreen from '../screens/UpdatePasswordScreen';
import MainTabNavigator from './MainTabNavigator';

export type RootStackParamList = {
  Main: undefined;
  Setup: undefined;
  Intro: undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  UpdatePassword: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const INTRO_KEY = 'has_seen_onboarding';

function readInitialWebIntroSeen(): boolean | null {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(INTRO_KEY) === 'true';
  } catch {
    return null;
  }
}

function Intro({ navigation, onSeen }: NativeStackScreenProps<RootStackParamList, 'Intro'> & { onSeen: () => void }) {
  return (
    <IntroScreen onFinish={(next) => {
      // Best effort: if storage fails the intro simply shows again next launch.
      AsyncStorage.setItem(INTRO_KEY, 'true').catch(() => {});
      navigation.replace(next);
      onSeen();
    }} />
  );
}

/**
 * Launch flow: the splash plays while auth and the intro flag load. Then a signed-in person goes
 * straight to Beranda (or to Setup if they never finished it); a first-time visitor sees the intro;
 * anyone else lands on Login.
 */
export default function AppNavigator({ fontsReady = true }: { fontsReady?: boolean }) {
  const { user, profile, initialized } = useAuth();
  const { colors } = useTheme();
  const [seenIntro, setSeenIntro] = useState<boolean | null>(() => readInitialWebIntroSeen());
  const [splashDone, setSplashDone] = useState(false);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const exitConfirmRef = useRef(false);
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const finishSplash = useCallback(() => setSplashDone(true), []);

  const armWebBackGuard = useCallback(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if ((window.history.state as { uangqGuard?: boolean } | null)?.uangqGuard !== true) {
      window.history.pushState({ uangqGuard: true }, '', window.location.href);
    }
  }, []);

  const navigateBackOrConfirm = useCallback((): 'handled' | 'confirm' => {
    if (!navigationRef.isReady()) return 'handled';
    const action = resolveHardwareBackAction(navigationRef.getRootState());
    if (action === 'go_back' && navigationRef.canGoBack()) {
      navigationRef.goBack();
      return 'handled';
    }
    if (action === 'go_home_tab') {
      navigationRef.navigate('Main', { screen: 'Beranda' } as never);
      return 'handled';
    }
    exitConfirmRef.current = true;
    setExitConfirmOpen(true);
    return 'confirm';
  }, [navigationRef]);

  const cancelExit = useCallback(() => {
    exitConfirmRef.current = false;
    setExitConfirmOpen(false);
    armWebBackGuard();
  }, [armWebBackGuard]);

  const confirmExit = useCallback(() => {
    exitConfirmRef.current = false;
    setExitConfirmOpen(false);
    if (Platform.OS === 'android') {
      BackHandler.exitApp();
      return;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.history.back();
      window.close();
    }
  }, []);

  useEffect(() => {
    if (seenIntro !== null) return;
    let active = true;
    AsyncStorage.getItem(INTRO_KEY).then(
      (value) => { if (active) setSeenIntro(value === 'true'); },
      () => { if (active) setSeenIntro(false); },
    );
    return () => { active = false; };
  }, [seenIntro]);

  const navigationTheme = useMemo(() => {
    const base = colors.dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: { ...base.colors, background: colors.bgPrimary, card: colors.bgTabBar, text: colors.textPrimary, border: colors.border, primary: colors.accent },
    };
  }, [colors]);

  const ready = initialized && seenIntro !== null && fontsReady;

  useEffect(() => {
    if (!firebaseConfigured || !ready || !splashDone || Platform.OS !== 'web' || typeof window === 'undefined') return;
    armWebBackGuard();
    const onPopState = () => {
      if (exitConfirmRef.current) {
        exitConfirmRef.current = false;
        setExitConfirmOpen(false);
        return;
      }
      const outcome = navigateBackOrConfirm();
      if (outcome === 'handled') {
        armWebBackGuard();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [ready, splashDone, armWebBackGuard, navigateBackOrConfirm]);

  useEffect(() => {
    if (!firebaseConfigured || !ready || !splashDone || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (exitConfirmRef.current) {
        confirmExit();
        return true;
      }
      navigateBackOrConfirm();
      return true;
    });
    return () => sub.remove();
  }, [ready, splashDone, confirmExit, navigateBackOrConfirm]);

  if (!firebaseConfigured) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bgPrimary }]}>
        <LogoMark size={56} color={colors.accent} ground={colors.bgPrimary} coinInk={colors.onAccent} />
        <Text style={[styles.title, { color: colors.textPrimary }]}>UangQ belum terhubung ke Firebase</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          Salin .env.example menjadi .env.local, isi konfigurasi aplikasi web dari Firebase Console, lalu jalankan ulang Expo. Panduannya ada di README.
        </Text>
      </View>
    );
  }

  if (!ready || !splashDone) return <Splash onDone={finishSplash} waiting={splashDone && !ready} />;

  return (
    <NavigationContainer ref={navigationRef} theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
        {user ? (
          profile?.setupDone === false ? (
            <Stack.Screen name="Setup" navigationKey={user.id} component={SetupScreen} />
          ) : (
            <Stack.Group navigationKey={user.id} screenOptions={{ animation: 'default' }}>
              <Stack.Screen name="Main" component={MainTabNavigator} />
              <Stack.Screen name="UpdatePassword" component={UpdatePasswordScreen} />
            </Stack.Group>
          )
        ) : (
          <Stack.Group>
            {!seenIntro && <Stack.Screen name="Intro">{(props) => <Intro {...props} onSeen={() => setSeenIntro(true)} />}</Stack.Screen>}
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          </Stack.Group>
        )}
      </Stack.Navigator>
      {exitConfirmOpen && (
        <ConfirmDialog
          title="Keluar dari UangQ?"
          message="Tekan tombol kembali sekali lagi atau ketuk Keluar untuk menutup aplikasi."
          action="Keluar"
          onConfirm={confirmExit}
          onCancel={cancelExit}
          onHardwareBack={confirmExit}
        />
      )}
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, padding: 28 },
  title: { fontFamily: fonts.bold, fontSize: 18, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlign: 'center' },
});
