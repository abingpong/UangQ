import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Camera, ChevronRight, ImageUp, Mic, PenLine, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius } from '../constants/type';
import type { CaptureMode } from './QuickCapture';

export type CaptureChoice = CaptureMode | 'library' | 'manual';

/** Bottom sheet behind the centre "+" button: the two fast ways to record come first and largest. */
export default function CaptureSheet({ visible, onClose, onChoose }: { visible: boolean; onClose: () => void; onChoose: (choice: CaptureChoice) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const hero = (choice: CaptureMode, Icon: LucideIcon, title: string, hint: string, gradient: readonly [string, string]) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={hint}
      onPress={() => onChoose(choice)}
      style={({ pressed }) => [styles.heroWrap, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
    >
      <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroIcon}><Icon size={26} color="#FFFFFF" strokeWidth={2.2} /></View>
        <Text style={styles.heroTitle}>{title}</Text>
        <Text style={styles.heroHint}>{hint}</Text>
      </LinearGradient>
    </Pressable>
  );

  const row = (choice: CaptureChoice, Icon: LucideIcon, title: string, hint: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={() => onChoose(choice)}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.bgInput : colors.bgCard, borderColor: colors.border }]}
    >
      <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><Icon size={20} color={colors.accent} /></View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[styles.rowHint, { color: colors.textSecondary }]}>{hint}</Text>
      </View>
      <ChevronRight size={18} color={colors.textMuted} />
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Tutup" style={styles.scrim} onPress={onClose} />
      <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.bgPrimary, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View style={[styles.grabber, { backgroundColor: colors.border }]} />
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>Catat transaksi</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Tutup" onPress={onClose} hitSlop={8} style={[styles.close, { backgroundColor: colors.bgCard }]}>
            <X size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
        <Text style={[styles.lead, { color: colors.textSecondary }]}>UangQ mengisi formulirnya, Anda tinggal memeriksa lalu menyimpan.</Text>
        <View style={styles.heroes}>
          {hero('voice', Mic, 'Rekam suara', '“Makan siang 25 ribu”', ['#5B47E0', '#7C3AED'])}
          {hero('receipt', Camera, 'Foto struk', 'Nota atau struk belanja', ['#047857', '#0F766E'])}
        </View>
        <View style={styles.rows}>
          {Platform.OS !== 'web' && row('library', ImageUp, 'Struk dari galeri', 'Pilih foto struk yang sudah tersimpan')}
          {row('manual', PenLine, 'Ketik manual', 'Isi nominal dan kategori sendiri')}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(14,12,40,0.45)' },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, paddingHorizontal: 18, paddingTop: 10, gap: 14, width: '100%', maxWidth: 440, alignSelf: 'center' },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 2 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.display, fontSize: 20, letterSpacing: -0.4 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  lead: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, marginTop: -6 },
  heroes: { flexDirection: 'row', gap: 12 },
  heroWrap: { flex: 1 },
  hero: { borderRadius: radius.card, padding: 16, minHeight: 150, justifyContent: 'flex-end', gap: 4 },
  heroIcon: { position: 'absolute', top: 16, left: 16, width: 48, height: 48, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 17 },
  heroHint: { color: 'rgba(255,255,255,0.9)', fontFamily: fonts.medium, fontSize: 12.5 },
  rows: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.control + 2, borderWidth: 1, minHeight: 64 },
  rowIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  rowHint: { fontFamily: fonts.regular, fontSize: 12.5 },
});
