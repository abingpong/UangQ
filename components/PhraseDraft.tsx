import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Mic, Square } from 'lucide-react-native';
import { ActionButton, financeStyles } from './FinanceUI';
import { useTheme } from '../context/ThemeContext';
import { fonts, radius } from '../constants/type';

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

function browserRecognition(): (new () => Recognition) | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

/**
 * Offline path for voice capture: the person types (or, in browsers that support it, dictates) one phrase
 * like "parkir 5 ribu", and the phrase is read on the device. Works without the AI server.
 */
export default function PhraseDraft({ onSubmit, initial = '' }: { onSubmit: (phrase: string) => void; initial?: string }) {
  const { colors } = useTheme();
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
          placeholder="Contoh: parkir 5 ribu"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.textPrimary }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
        />
        {Recognition && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={listening ? 'Berhenti mendikte' : 'Dikte dengan mikrofon browser'}
            onPress={toggleMic}
            style={[styles.mic, { backgroundColor: listening ? colors.red : colors.accentSoft }]}
          >
            {listening ? <Square size={14} color="#FFFFFF" fill="#FFFFFF" /> : <Mic size={18} color={colors.accent} />}
          </Pressable>
        )}
      </View>
      {!!error && <Text accessibilityRole="alert" style={[financeStyles.muted, { color: colors.red }]}>{error}</Text>}
      <ActionButton label="Isi formulir dari kalimat" onPress={() => onSubmit(phrase)} disabled={listening || !phrase.trim()} variant="secondary" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radius.control, paddingLeft: 16, paddingRight: 6, minHeight: 54 },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 16, paddingVertical: 12 },
  mic: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
