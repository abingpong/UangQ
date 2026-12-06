import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Mic, Square } from 'lucide-react-native';
import { ActionButton, financeStyles } from './FinanceUI';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius } from '../constants/type';
import { localDraft } from '../lib/localDraft';
import { localDateKey } from '../lib/transactionInput';

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

const EXAMPLE_CHIPS = ['Makan 25rb', 'Parkir goceng', 'Kopi 18k kemarin', 'Gaji 5jt'] as const;

function browserRecognition(): (new () => Recognition) | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

interface Props {
  onSubmit: (phrase: string) => void;
  initial?: string;
  categories?: { income: string[]; expense: string[] };
  wallets?: readonly { id: string; name: string }[];
  formatNumber?: (n: number) => string;
}

/**
 * Offline path for voice capture: the person types (or, in browsers that support it, dictates) one phrase
 * like "parkir goceng kemarin", and the phrase is read on the device. Works without the AI server.
 */
export default function PhraseDraft({ onSubmit, initial = '', categories, wallets, formatNumber: fmt }: Props) {
  const { colors, formatNumber: themeFormatNumber } = useTheme();
  const formatNumber = fmt ?? themeFormatNumber;
  const [phrase, setPhrase] = useState(initial);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recognition = useRef<Recognition | null>(null);
  const Recognition = browserRecognition();

  useEffect(() => () => {
    if (recognition.current) {
      recognition.current.onend = null;
      recognition.current.onresult = null;
      recognition.current.onerror = null;
      recognition.current.abort();
    }
  }, []);

  const today = localDateKey(new Date());
  const preview = useMemo(() => {
    if (!phrase.trim() || !categories) return null;
    return localDraft(phrase, categories, today, wallets);
  }, [phrase, categories, today, wallets]);

  const matchedWalletName = useMemo(() => {
    if (!preview?.walletId || !wallets) return null;
    return wallets.find((wallet) => wallet.id === preview.walletId)?.name ?? null;
  }, [preview?.walletId, wallets]);

  const yesterday = useMemo(() => {
    const [y, m, d] = today.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d - 1));
    return `${String(dt.getUTCFullYear()).padStart(4, '0')}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
  }, [today]);

  function toggleMic() {
    if (!Recognition) return;
    if (listening) return recognition.current?.stop();
    setError('');
    const instance = new Recognition();
    instance.lang = 'id-ID';
    instance.interimResults = true;
    instance.onresult = ({ results }) => setPhrase(Array.from(results, (result) => result[0].transcript).join(' ').slice(0, 300));
    instance.onend = () => setListening(false);
    instance.onerror = ({ error: reason }) => {
      setListening(false);
      setError(reason === 'not-allowed' ? 'Izin mikrofon ditolak. Anda tetap bisa mengetik.' : 'Suara belum tertangkap. Coba lagi atau ketik saja.');
    };
    recognition.current = instance;
    try {
      instance.start();
      setListening(true);
    } catch {
      setError('Mikrofon tidak dapat dimulai. Anda tetap bisa mengetik.');
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={[styles.inputRow, { backgroundColor: colors.bgInput, borderColor: listening ? colors.accent : colors.border }]}>
        <TextInput
          accessibilityLabel="Kalimat transaksi"
          value={phrase}
          onChangeText={(text) => { setPhrase(text); setError(''); }}
          onSubmitEditing={() => phrase.trim() && onSubmit(phrase)}
          editable={!listening}
          maxLength={300}
          returnKeyType="done"
          placeholder="Contoh: parkir goceng kemarin"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.textPrimary }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
        {Recognition && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={listening ? 'Berhenti mendikte' : 'Dikte dengan mikrofon browser'}
            onPress={toggleMic}
            hitSlop={4}
            style={[styles.mic, { backgroundColor: listening ? colors.red : colors.accentSoft }]}
          >
            {listening ? <Square size={14} color="#FFFFFF" fill="#FFFFFF" /> : <Mic size={16} color={colors.accent} />}
          </Pressable>
        )}
      </View>

      {!phrase.trim() && (
        <View style={styles.chips}>
          {EXAMPLE_CHIPS.map((example) => (
            <Pressable
              key={example}
              accessibilityRole="button"
              onPress={() => { setPhrase(example); setError(''); }}
              style={[styles.chip, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
            >
              <Text style={[styles.chipText, { color: colors.textSecondary }]}>{example}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {preview && (
        <View style={[styles.previewStrip, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
          <View style={[styles.badge, { backgroundColor: preview.type === 'income' ? colors.greenBg : colors.redBg }]}>
            <Text style={[styles.badgeText, { color: preview.type === 'income' ? colors.green : colors.red }]}>
              {preview.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}
            </Text>
          </View>
          <Text numberOfLines={1} style={[styles.previewText, { color: preview.amount ? colors.textPrimary : colors.textMuted }]}>
            {preview.amount ? `Rp${formatNumber(preview.amount)}` : 'nominal belum terbaca'}
            {preview.category ? ` · ${preview.category}` : ''}
            {matchedWalletName ? ` · ${matchedWalletName}` : ''}
            {preview.date && preview.date !== today ? ` · ${preview.date === yesterday ? 'Kemarin' : preview.date}` : ''}
          </Text>
        </View>
      )}

      {!!error && <Text accessibilityRole="alert" style={[financeStyles.muted, { color: colors.red }]}>{error}</Text>}
      <ActionButton size="sm" label="Isi formulir dari kalimat" onPress={() => onSubmit(phrase)} disabled={listening || !phrase.trim()} variant="secondary" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.control, paddingLeft: 12, paddingRight: 6, minHeight: 44 },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 14.5, paddingVertical: 10 },
  mic: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  chipText: { fontFamily: fonts.medium, fontSize: 12 },
  previewStrip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.control, borderWidth: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontFamily: fonts.bold, fontSize: 11 },
  previewText: { flex: 1, fontFamily: fonts.semibold, fontSize: 12.5 },
});
