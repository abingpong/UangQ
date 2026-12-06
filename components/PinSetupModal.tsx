import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { X } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PinPad from './PinPad';
import { fonts } from '../constants/type';
import { usePinLock } from '../context/PinLockContext';
import { useTheme } from '../context/ThemeContext';

export type PinSetupMode = 'setup' | 'change' | 'disable';
type Step = 'verify' | 'enter' | 'confirm';

/** The flows for turning the PIN lock on, changing its PIN and turning it off. */
export default function PinSetupModal({ mode, onClose, onDone }: { mode: PinSetupMode; onClose: () => void; onDone: (message: string) => void }) {
  const { colors } = useTheme();
  const { setPin, verifyPin, disablePin } = usePinLock();
  const [step, setStep] = useState<Step>(mode === 'setup' ? 'enter' : 'verify');
  const [firstPin, setFirstPin] = useState('');
  const [message, setMessage] = useState('');

  const copy: Record<Step, { title: string; subtitle: string }> = {
    verify: { title: 'Masukkan PIN saat ini', subtitle: mode === 'disable' ? 'Untuk mematikan kunci PIN, konfirmasi PIN Anda.' : 'Konfirmasi PIN lama sebelum membuat yang baru.' },
    enter: { title: mode === 'change' ? 'Buat PIN baru' : 'Buat PIN', subtitle: 'Pilih 6 angka yang mudah Anda ingat tetapi sulit ditebak.' },
    confirm: { title: 'Ulangi PIN', subtitle: 'Masukkan PIN yang sama sekali lagi untuk memastikan.' },
  };

  async function handle(pin: string): Promise<string | null> {
    if (step === 'verify') {
      if (!(await verifyPin(pin))) return 'PIN salah. Coba lagi.';
      if (mode === 'disable') {
        await disablePin();
        onDone('Kunci PIN dimatikan.');
        return null;
      }
      setStep('enter');
      return null;
    }
    if (step === 'enter') {
      setFirstPin(pin);
      setMessage('');
      setStep('confirm');
      return null;
    }
    if (pin !== firstPin) {
      setStep('enter');
      setFirstPin('');
      setMessage('PIN tidak sama. Buat ulang dari awal.');
      return null;
    }
    try {
      await setPin(pin);
    } catch {
      return 'PIN gagal disimpan. Pastikan Anda memakai HTTPS atau aplikasi UangQ.';
    }
    onDone(mode === 'change' ? 'PIN berhasil diganti.' : 'Kunci PIN aktif. UangQ akan meminta PIN saat dibuka.');
    return null;
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.bgPrimary }]}>
        <View style={styles.top}>
          <Pressable accessibilityRole="button" accessibilityLabel="Tutup" onPress={onClose} hitSlop={10} style={[styles.close, { backgroundColor: colors.bgCard }]}>
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.body}>
          <PinPad key={step} title={copy[step].title} subtitle={copy[step].subtitle} notice={message || undefined} onComplete={handle} />
          <Text style={[styles.hint, { color: colors.textMuted }]}>PIN hanya disimpan di perangkat ini, bukan di server.</Text>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { paddingHorizontal: 16, paddingTop: 8, alignItems: 'flex-end' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 18 },
  hint: { fontFamily: fonts.medium, fontSize: 12, textAlign: 'center' },
});
