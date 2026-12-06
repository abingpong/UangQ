import { useRef, useState } from 'react';
import type { TextInput } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { LockKeyhole, Mail, UserRound } from 'lucide-react-native';
import { requireAuth } from '../lib/firebase';
import { MIN_PASSWORD_LENGTH, authErrorMessage, isValidEmail, normalizeEmail } from '../lib/authInput';
import { MAX_NAME_LENGTH, cleanName, saveProfile } from '../lib/profile';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { useAuth } from '../context/AuthContext';
import { ActionButton, InlineNotice } from '../components/FinanceUI';
import { AuthLink, AuthShell, Field, GoogleButton, OrDivider, PasswordStrength } from '../components/AuthShell';

export default function RegisterScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'Register'>>();
  const { googleAvailable, signInWithGoogle, refreshProfile } = useAuth();
  const busy = loading || googleBusy;

  async function signUp() {
    if (busy) return;
    const displayName = cleanName(name);
    const signupEmail = normalizeEmail(email);
    setErrorMessage('');
    if (!displayName) return setErrorMessage('Tulis nama panggilan Anda.');
    if (!isValidEmail(signupEmail)) return setErrorMessage('Masukkan email yang valid.');
    if (password.length < MIN_PASSWORD_LENGTH) return setErrorMessage(`Kata sandi minimal ${MIN_PASSWORD_LENGTH} karakter.`);

    setLoading(true);
    try {
      const { user } = await createUserWithEmailAndPassword(requireAuth(), signupEmail, password);
      // The account exists now; the name is stored best-effort. Setup asks for it again if this fails.
      try {
        await updateProfile(user, { displayName });
        await saveProfile(user.uid, signupEmail, { name: displayName, setupDone: false });
      } catch {}
      await refreshProfile();
    } catch (error) {
      setErrorMessage(authErrorMessage(error, 'Gagal membuat akun. Periksa koneksi lalu coba lagi.'));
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
      setErrorMessage(authErrorMessage(error, 'Daftar dengan Google gagal. Coba lagi, atau gunakan email.'));
      setGoogleBusy(false);
    }
  }

  return (
    <AuthShell
      title="Buat akun UangQ"
      subtitle="Satu menit saja. Setelah ini, catat transaksi cukup dengan suara atau foto struk."
      onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      footer={<AuthLink prompt="Sudah punya akun?" action="Masuk" onPress={() => navigation.navigate('Login')} disabled={busy} />}
    >
      {!!errorMessage && <InlineNotice message={errorMessage} />}
      <Field
        label="Nama panggilan"
        icon={UserRound}
        value={name}
        onChangeText={(value) => { setName(value); setErrorMessage(''); }}
        placeholder="Contoh: Nabil"
        autoCapitalize="words"
        autoComplete="name"
        maxLength={MAX_NAME_LENGTH}
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        editable={!busy}
      />
      <Field
        ref={emailRef}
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
        placeholder={`Minimal ${MIN_PASSWORD_LENGTH} karakter`}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        returnKeyType="go"
        onSubmitEditing={signUp}
        editable={!busy}
      />
      <PasswordStrength value={password} />
      <ActionButton label={loading ? 'Membuat akun…' : 'Buat akun'} onPress={signUp} disabled={busy} />
      {googleAvailable && (
        <>
          <OrDivider />
          <GoogleButton onPress={google} busy={googleBusy} disabled={loading} />
        </>
      )}
    </AuthShell>
  );
}
