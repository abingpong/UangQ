import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ChevronRight, Compass, Wallet } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ActionButton, Choice, ConfirmDialog, InlineNotice, ScreenHeader, financeStyles } from '../components/FinanceUI';
import { useAuth } from '../context/AuthContext';
import { themeOptions, useTheme } from '../context/ThemeContext';
import type { ThemeType } from '../context/ThemeContext';
import { useTour } from '../context/TourContext';
import { MAX_NAME_LENGTH, cleanName, saveProfile } from '../lib/profile';
import type { RootStackParamList } from '../navigation/AppNavigator';
import type { HomeStackParamList, MainTabParamList } from '../navigation/MainTabNavigator';
import { fonts } from '../constants/type';

type Props = CompositeScreenProps<NativeStackScreenProps<HomeStackParamList, 'Settings'>, NativeStackScreenProps<RootStackParamList>>;

export default function SettingsScreen({ navigation }: Props) {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { theme, setTheme, colors } = useTheme();
  const { startTour } = useTour();
  const userId = user?.id;
  const savedName = profile?.name ?? '';
  const [draft, setDraft] = useState(savedName);
  const [profileMessage, setProfileMessage] = useState('');
  const [pageError, setPageError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);

  async function updateName() {
    if (!userId || operation.current) return;
    const name = cleanName(draft);
    setProfileMessage('');
    if (!name) return setProfileMessage('Nama tidak boleh kosong.');
    if (name === savedName) return setDraft(name);
    operation.current = true;
    setBusy(true);
    try {
      await saveProfile(userId, user?.email ?? null, { name });
      await refreshProfile();
      setDraft(name);
      setProfileMessage('Nama tersimpan.');
    } catch {
      setProfileMessage('Nama gagal disimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function chooseTheme(value: ThemeType) {
    if (operation.current || value === theme) return;
    operation.current = true;
    setBusy(true);
    setPageError('');
    try {
      await setTheme(value);
    } catch {
      setPageError('Pilihan tema gagal disimpan. Coba lagi.');
    } finally {
      operation.current = false;
      setBusy(false);
    }
  }

  async function leave() {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setPageError('');
    try {
      await signOut();
    } catch {
      setPageError('Keluar gagal. Coba lagi.');
    } finally {
      setLeaving(false);
      operation.current = false;
      setBusy(false);
    }
  }

  const section = [styles.section, { backgroundColor: colors.bgCard }];
  const heading = [styles.heading, { color: colors.textPrimary }];
  const description = [financeStyles.muted, { color: colors.textSecondary }];

  return (
    <SafeAreaView edges={['top']} style={[financeStyles.screen, { backgroundColor: colors.bgPrimary }]}>
      <ScreenHeader title="Akun" onBack={navigation.getState().index > 0 ? () => navigation.goBack() : undefined} />
      <ScrollView contentContainerStyle={financeStyles.content} keyboardShouldPersistTaps="handled">
        {!!pageError && <InlineNotice message={pageError} />}
        <View style={section}>
          <Text accessibilityRole="header" style={heading}>Profil</Text>
          <Text style={description}>{user?.email}</Text>
          <Text style={[financeStyles.label, { color: colors.textPrimary }]}>Nama panggilan</Text>
          <TextInput accessibilityLabel="Nama panggilan" value={draft} onChangeText={(value) => { setDraft(value); setProfileMessage(''); }} placeholder="Nama Anda" placeholderTextColor={colors.textMuted} style={[financeStyles.input, { backgroundColor: colors.bgInput, borderColor: colors.border, color: colors.textPrimary }]} editable={!busy} autoCapitalize="words" maxLength={MAX_NAME_LENGTH} onSubmitEditing={updateName} />
          {!!profileMessage && <Text accessibilityLiveRegion="polite" style={description}>{profileMessage}</Text>}
          <ActionButton label="Simpan nama" onPress={updateName} disabled={busy || cleanName(draft) === savedName} variant="secondary" />
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Accounts')}
          style={({ pressed }) => [styles.link, { backgroundColor: pressed ? colors.bgInput : colors.bgCard }]}
        >
          <View style={[styles.linkIcon, { backgroundColor: colors.accentSoft }]}><Wallet size={20} color={colors.accent} /></View>
          <View style={styles.linkText}>
            <Text style={heading}>Dompet</Text>
            <Text style={description}>Tambah, lihat saldo, atau arsipkan dompet</Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            navigation.getParent<BottomTabNavigationProp<MainTabParamList>>()?.navigate('Beranda', { screen: 'HomeMain', params: { tour: Date.now() } });
            startTour();
          }}
          style={({ pressed }) => [styles.link, { backgroundColor: pressed ? colors.bgInput : colors.bgCard }]}
        >
          <View style={[styles.linkIcon, { backgroundColor: colors.accentSoft }]}><Compass size={20} color={colors.accent} /></View>
          <View style={styles.linkText}>
            <Text style={heading}>Panduan fitur</Text>
            <Text style={description}>Lihat ulang langkah pengenalan Beranda & fitur UangQ</Text>
          </View>
          <ChevronRight size={18} color={colors.textMuted} />
        </Pressable>
        <View style={section}>
          <Text accessibilityRole="header" style={heading}>Tampilan</Text>
          <View style={financeStyles.choices}>
            {themeOptions.map((option) => <Choice key={option.value} swatch={option.swatch} label={option.label} selected={theme === option.value} onPress={() => chooseTheme(option.value)} disabled={busy} />)}
          </View>
          <Text style={description}>Mata uang · Rupiah (IDR)</Text>
        </View>
        <View style={section}>
          <Text accessibilityRole="header" style={heading}>Keamanan akun</Text>
          {user?.passwordSignIn && <ActionButton label="Ubah kata sandi" onPress={() => navigation.navigate('UpdatePassword')} variant="secondary" disabled={busy} />}
          <ActionButton label="Keluar" onPress={() => setLeaving(true)} variant="danger" disabled={busy} />
        </View>
      </ScrollView>
      {leaving && <ConfirmDialog title="Keluar dari UangQ?" message="Masuk kembali dengan email Anda untuk mengakses data keuangan." action="Keluar" busy={busy} onConfirm={leave} onCancel={() => setLeaving(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  section: { borderRadius: 20, padding: 16, gap: 10 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 16 },
  linkIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  linkText: { flex: 1, gap: 2 },
  heading: { fontSize: 17, fontFamily: fonts.bold },
});
