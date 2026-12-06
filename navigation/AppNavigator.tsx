import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../constants/type';
import { LogoMark } from '../components/Logo';
import { Splash } from '../components/Splash';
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
  const finishSplash = useCallback(() => setSplashDone(true), []);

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

  const ready = initialized && seenIntro !== null && fontsReady;
  if (!ready || !splashDone) return <Splash onDone={finishSplash} waiting={splashDone && !ready} />;

  return (
    <NavigationContainer theme={navigationTheme}>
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
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 14, padding: 28 },
  title: { fontFamily: fonts.bold, fontSize: 18, textAlign: 'center' },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, textAlign: 'center' },
});
