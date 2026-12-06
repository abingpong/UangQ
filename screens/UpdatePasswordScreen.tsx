import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { KeyRound, LockKeyhole } from 'lucide-react-native';
import { requireAuth } from '../lib/firebase';
import { MIN_PASSWORD_LENGTH, authErrorMessage } from '../lib/authInput';
import { ActionButton, InlineNotice } from '../components/FinanceUI';
import { AuthShell, Field, PasswordStrength } from '../components/AuthShell';

export default function UpdatePasswordScreen() {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const navigation = useNavigation();

  async function handleUpdate() {
    if (loading) return;
    const user = requireAuth().currentUser;
    if (!user?.email) return setErrorMessage('Sesi berakhir. Masuk lagi lalu coba ulang.');
    if (!current) return setErrorMessage('Masukkan kata sandi saat ini.');
    if (password.length < MIN_PASSWORD_LENGTH) return setErrorMessage(`Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`);
    if (password === current) return setErrorMessage('Kata sandi baru harus berbeda dari yang lama.');
    setErrorMessage('');
    setLoading(true);
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
      await updatePassword(user, password);
      setCurrent('');
      setPassword('');
      setUpdated(true);
    } catch (error) {
      setErrorMessage(authErrorMessage(error, 'Kata sandi gagal diubah. Periksa koneksi lalu coba lagi.'));
    } finally {
      setLoading(false);
    }
  }

  if (updated) {
    return (
      <AuthShell onBack={() => navigation.goBack()} title="Kata sandi diubah" subtitle="Gunakan kata sandi baru saat masuk berikutnya.">
        <ActionButton label="Kembali ke Akun" onPress={() => navigation.goBack()} />
      </AuthShell>
    );
  }

  return (
    <AuthShell onBack={loading ? undefined : () => navigation.goBack()} title="Ubah kata sandi" subtitle="Hindari kata sandi yang juga dipakai di aplikasi lain.">
      {!!errorMessage && <InlineNotice message={errorMessage} />}
      <Field label="Kata sandi saat ini" icon={KeyRound} value={current} onChangeText={(value) => { setCurrent(value); setErrorMessage(''); }} secureTextEntry autoCapitalize="none" autoComplete="current-password" editable={!loading} />
      <Field label="Kata sandi baru" icon={LockKeyhole} value={password} onChangeText={(value) => { setPassword(value); setErrorMessage(''); }} placeholder={`Minimal ${MIN_PASSWORD_LENGTH} karakter`} secureTextEntry autoCapitalize="none" autoComplete="new-password" editable={!loading} returnKeyType="go" onSubmitEditing={handleUpdate} />
      <PasswordStrength value={password} />
      <ActionButton label={loading ? 'Menyimpan…' : 'Simpan kata sandi'} onPress={handleUpdate} disabled={loading} />
    </AuthShell>
  );
}
