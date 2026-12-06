import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { sendPasswordResetEmail } from 'firebase/auth';
import { Mail } from 'lucide-react-native';
import { requireAuth } from '../lib/firebase';
import { authErrorMessage, isValidEmail, normalizeEmail } from '../lib/authInput';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { ActionButton, InlineNotice } from '../components/FinanceUI';
import { AuthShell, Field } from '../components/AuthShell';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList, 'ForgotPassword'>>();
  const back = () => navigation.popTo('Login');

  async function handleReset() {
    if (loading) return;
    const resetEmail = normalizeEmail(email);
    setErrorMessage('');
    if (!isValidEmail(resetEmail)) return setErrorMessage('Masukkan email yang valid.');
    setLoading(true);
    try {
      const auth = requireAuth();
      auth.languageCode = 'id';
      await sendPasswordResetEmail(auth, resetEmail);
      setSentTo(resetEmail);
    } catch (error) {
      setErrorMessage(authErrorMessage(error, 'Gagal mengirim link reset. Periksa koneksi lalu coba lagi.'));
    } finally {
      setLoading(false);
    }
  }

  if (sentTo) {
    return (
      <AuthShell
        onBack={back}
        backLabel="Kembali ke halaman masuk"
        title="Cek email Anda"
        subtitle={`Jika ${sentTo} terdaftar, link untuk membuat kata sandi baru sudah dikirim. Periksa juga folder spam.`}
      >
        <ActionButton label="Kembali ke halaman masuk" onPress={back} />
      </AuthShell>
    );
  }

  return (
    <AuthShell onBack={back} backLabel="Kembali ke halaman masuk" title="Lupa kata sandi?" subtitle="Masukkan email akun UangQ Anda. Kami kirim link untuk membuat kata sandi baru.">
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
        editable={!loading}
        returnKeyType="go"
        onSubmitEditing={handleReset}
      />
      <ActionButton label={loading ? 'Mengirim…' : 'Kirim link reset'} onPress={handleReset} disabled={loading} />
    </AuthShell>
  );
}
