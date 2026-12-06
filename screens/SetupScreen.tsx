import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Banknote, Building2, Smartphone, UserRound } from 'lucide-react-native';
import { ActionButton, InlineNotice } from '../components/FinanceUI';
import { AuthLink, AuthShell, Field } from '../components/AuthShell';
import ProviderPicker from '../components/ProviderPicker';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius, size } from '../constants/type';
import { createWallet } from '../lib/financeData';
import type { WalletKind } from '../lib/financeData';
import { MAX_NAME_LENGTH, cleanName, saveProfile } from '../lib/profile';
import { parseInitialBalance } from '../lib/transactionInput';

const KINDS = [
  { type: 'cash', label: 'Tunai', name: 'Dompet tunai', Icon: Banknote },
  { type: 'bank', label: 'Rekening bank', name: 'Rekening bank', Icon: Building2 },
  { type: 'ewallet', label: 'E-wallet', name: 'E-wallet', Icon: Smartphone },
] as const;

/** Right after sign-up: the name UangQ greets you with, then the first wallet and its balance. */
export default function SetupScreen() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { colors, formatNumber } = useTheme();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<WalletKind>('cash');
  const [providerCode, setProviderCode] = useState('');
  const [walletName, setWalletName] = useState<string>(KINDS[0].name);
  const [balance, setBalance] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // One id per wallet attempt: a retry after a lost connection never creates a second wallet.
  const walletId = useRef<string | null>(null);
  const savedName = profile?.name ?? user?.displayName ?? '';

  // Right after sign-up the name may arrive a moment after this screen opens.
  useEffect(() => {
    if (savedName) setName((current) => current || savedName);
  }, [savedName]);

  function nameNext() {
    if (!cleanName(name)) return setError('Tulis nama panggilan Anda.');
    setError('');
    setStep(2);
  }

  async function finish(withWallet: boolean) {
    if (!user || busy) return;
    const startingBalance = balance.trim() ? parseInitialBalance(balance) : 0;
    if (withWallet) {
      if (!walletName.trim()) return setError('Beri nama dompet ini.');
      if (startingBalance === null || startingBalance < 0) return setError('Tulis saldo dalam Rupiah bulat, misalnya 150.000 atau 0.');
    }
    setBusy(true);
    setError('');
    try {
      if (withWallet) {
        walletId.current ??= randomUUID();
        await createWallet(user.id, { id: walletId.current, name: walletName.trim(), type: kind, providerCode: providerCode || null, balance: startingBalance ?? 0 });
      }
      await saveProfile(user.id, user.email, { name: cleanName(name), setupDone: true });
      await refreshProfile();
    } catch {
      setError('Belum tersimpan. Periksa koneksi lalu coba lagi.');
      setBusy(false);
    }
  }

  const progress = (
    <View style={styles.progress} accessible accessibilityLabel={`Langkah ${step} dari 2`}>
      {[1, 2].map((item) => <View key={item} style={[styles.progressBar, { backgroundColor: item <= step ? colors.accent : colors.border }]} />)}
    </View>
  );

  const leave = <AuthLink prompt="Bukan akun Anda?" action="Keluar" onPress={() => void signOut()} disabled={busy} />;

  if (step === 1) {
    return (
      <AuthShell title="Halo! Siapa nama Anda?" subtitle="UangQ memakai nama ini untuk menyapa Anda di Beranda." footer={leave}>
        {progress}
        {!!error && <InlineNotice message={error} />}
        <Field
          label="Nama panggilan"
          icon={UserRound}
          value={name}
          onChangeText={(value) => { setName(value); setError(''); }}
          placeholder="Contoh: Nabil"
          autoCapitalize="words"
          autoComplete="name"
          maxLength={MAX_NAME_LENGTH}
          returnKeyType="next"
          onSubmitEditing={nameNext}
        />
        <ActionButton label="Lanjut" onPress={nameNext} />
      </AuthShell>
    );
  }

  const amount = parseInitialBalance(balance);
  return (
    <AuthShell
      title="Dompet pertama Anda"
      subtitle="Di mana uang Anda sekarang? Isi saldonya agar Beranda langsung akurat."
      onBack={busy ? undefined : () => { setError(''); setStep(1); }}
      footer={(
        <Pressable accessibilityRole="button" onPress={() => finish(false)} disabled={busy} style={styles.later}>
          <Text style={[styles.laterText, { color: colors.textSecondary }]}>Lewati, atur dompet nanti</Text>
        </Pressable>
      )}
    >
      {progress}
      {!!error && <InlineNotice message={error} />}
      <View style={styles.kinds} accessibilityRole="radiogroup">
        {KINDS.map(({ type, label, name: suggested, Icon }) => {
          const selected = kind === type;
          return (
            <Pressable
              key={type}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: busy }}
              disabled={busy}
              onPress={() => {
                if (selected) return;
                // Replace the suggested name only if the person has not typed their own.
                if (KINDS.some((item) => item.name === walletName) || !walletName.trim()) setWalletName(suggested);
                setProviderCode('');
                setKind(type);
              }}
              style={[styles.kind, { backgroundColor: selected ? colors.accentSoft : colors.bgCard, borderColor: selected ? colors.accent : colors.border }]}
            >
              <View style={[styles.kindIcon, { backgroundColor: selected ? colors.accent : colors.bgInput }]}>
                <Icon size={20} color={selected ? colors.onAccent : colors.textSecondary} />
              </View>
              <Text style={[styles.kindText, { color: selected ? colors.accent : colors.textPrimary }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {(kind === 'bank' || kind === 'ewallet') && (
        <ProviderPicker
          kind={kind}
          selectedCode={providerCode}
          disabled={busy}
          onSelect={(option) => {
            setProviderCode(option ? option.code : '');
            if (option) {
              setWalletName(option.name);
              setError('');
            }
          }}
        />
      )}
      <Field label="Nama dompet" value={walletName} onChangeText={(value) => { setWalletName(value); setError(''); }} placeholder="Contoh: BCA, GoPay, Wise" maxLength={40} editable={!busy} />
      <View style={[styles.balanceBox, { backgroundColor: colors.bgCard, borderColor: colors.border }]}>
        <Text style={[styles.balanceLabel, { color: colors.textSecondary }]}>Saldo saat ini</Text>
        <View style={styles.balanceRow}>
          <Text style={[styles.rp, { color: colors.accent }]}>Rp</Text>
          <TextInput
            accessibilityLabel="Saldo saat ini dalam Rupiah"
            value={balance}
            onChangeText={(value) => { setBalance(value); setError(''); }}
            onBlur={() => { if (amount !== null && amount >= 0) setBalance(formatNumber(amount)); }}
            placeholder="0"
            placeholderTextColor={colors.textMuted}
            keyboardType="numeric"
            maxLength={20}
            editable={!busy}
            style={[styles.balanceInput, { color: colors.textPrimary }, ({ outlineStyle: 'none' } as object)]}
          />
        </View>
        <Text style={[styles.balanceHint, { color: colors.textSecondary }]}>Boleh 0. Saldo berubah otomatis setiap Anda mencatat transaksi.</Text>
      </View>
      <ActionButton label={busy ? 'Menyimpan…' : 'Mulai mencatat'} onPress={() => finish(true)} disabled={busy} />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  progress: { flexDirection: 'row', gap: 6 },
  progressBar: { flex: 1, height: 5, borderRadius: 3 },
  kinds: { flexDirection: 'row', gap: 10 },
  kind: { flex: 1, borderWidth: 1.5, borderRadius: radius.card - 4, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center', gap: 8 },
  kindIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  kindText: { fontFamily: fonts.bold, fontSize: 12.5, textAlign: 'center' },
  balanceBox: { borderWidth: 1, borderRadius: radius.card - 4, padding: 16, gap: 4 },
  balanceLabel: { fontFamily: fonts.semibold, fontSize: size.small },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rp: { fontFamily: fonts.bold, fontSize: 22 },
  balanceInput: { flex: 1, minWidth: 0, fontFamily: fonts.display, fontSize: 34, letterSpacing: -0.8, paddingVertical: 2, fontVariant: ['tabular-nums'] },
  balanceHint: { fontFamily: fonts.regular, fontSize: size.caption, lineHeight: 17 },
  later: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontFamily: fonts.semibold, fontSize: 14 },
});
