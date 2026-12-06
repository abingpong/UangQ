import { useEffect, useRef, useState } from 'react';
import { Pressable, Text } from 'react-native';
import type { TextInput } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { LockKeyhole, Mail } from 'lucide-react-native';
import { requireAuth } from '../lib/firebase';
import { authErrorMessage, isValidEmail, normalizeEmail } from '../lib/authInput';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { fonts } from '../constants/type';
import { ActionButton, InlineNotice } from '../components/FinanceUI';
import { AuthLink, AuthShell, Field, GoogleButton, OrDivider } from '../components/AuthShell';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const passwordRef = useRef<TextInput>(null);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Login'>>();
  const { googleAvailable, signInWithGoogle, googleRedirectError } = useAuth();
  const { colors } = useTheme();
  const busy = loading || googleBusy;

  useEffect(() => {
    if (googleRedirectError) setErrorMessage(authErrorMessage(googleRedirectError, 'Masuk dengan Google gagal. Coba lagi, atau masuk dengan email.'));
  }, [googleRedirectError]);

  async function signIn() {
    if (busy) return;
    const loginEmail = normalizeEmail(email);
    if (!isValidEmail(loginEmail) || !password) {
      setErrorMessage('Masukkan email yang valid dan kata sandi Anda.');
      return;
    }
    setErrorMessage('');
    setLoading(true);
    try {
      // On success the navigator swaps to Beranda by itself.
      await signInWithEmailAndPassword(requireAuth(), loginEmail, password);
    } catch (error) {
      setErrorMessage(authErrorMessage(error, 'Gagal masuk. Coba lagi sebentar lagi.'));
      setLoading(false);
    }
  }

  async function google() {
    if (busy) return;
    setErrorMessage('');
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      setErrorMessage(authErrorMessage(error, 'Masuk dengan Google gagal. Coba lagi, atau masuk dengan email.'));
      setGoogleBusy(false);
    }
  }

  return (
    <AuthShell
      title="Selamat datang kembali"
      subtitle="Masuk untuk lanjut mencatat pemasukan dan pengeluaran Anda."
      footer={<AuthLink prompt="Belum punya akun?" action="Daftar sekarang" onPress={() => navigation.navigate('Register')} disabled={busy} />}
    >
      {!!errorMessage && <InlineNotice message={errorMessage} />}
      <Field
        label="Email"
        icon={Mail}
        value={email}
        onChangeText={(value) => { setEmail(value); setErrorMessage(''); }}
        placeholder="nama@contoh.com"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!busy}
      />
      <Field
        ref={passwordRef}
        label="Kata sandi"
        icon={LockKeyhole}
        value={password}
        onChangeText={(value) => { setPassword(value); setErrorMessage(''); }}
        placeholder="Kata sandi Anda"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        returnKeyType="go"
        onSubmitEditing={signIn}
        editable={!busy}
        trailing={(
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('ForgotPassword')} disabled={busy} hitSlop={10}>
            <Text style={{ color: colors.accent, fontFamily: fonts.semibold, fontSize: 13 }}>Lupa kata sandi?</Text>
          </Pressable>
        )}
      />
      <ActionButton label={loading ? 'Sedang masuk…' : 'Masuk'} onPress={signIn} disabled={busy} />
      {googleAvailable && (
        <>
          <OrDivider />
          <GoogleButton onPress={google} busy={googleBusy} disabled={loading} />
        </>
      )}
    </AuthShell>
  );
}
