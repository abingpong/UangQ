import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import type { RecordingOptions } from 'expo-audio';
import { Camera, ImageUp, Keyboard, Mic, PenLine, ScanLine, Square } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { AI_DAILY_LIMIT, AiQuotaError, consumeAiQuota, getAiQuotaStatus } from '../lib/aiQuota';
import type { AiQuotaStatus } from '../lib/aiQuota';
import { CaptureCancelledError, receiptPayload, requestDraft, voicePayload } from '../lib/capture';
import type { ReceiptImage, TransactionDraft } from '../lib/capture';
import { localDraft } from '../lib/localDraft';
import { localDateKey } from '../lib/transactionInput';
import { ActionButton, Card, InlineNotice } from './FinanceUI';
import PhraseDraft from './PhraseDraft';
import { fonts, radius } from '../constants/type';

export type CaptureMode = 'receipt' | 'voice';
type Phase =
  | { name: 'idle' }
  | { name: 'recording' }
  | { name: 'reading'; kind: CaptureMode }
  | { name: 'error'; kind: CaptureMode | null; message: string };

const MAX_RECORDING_MS = 60_000;

function webAudioMime() {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  return MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
}

const speechPreset: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64000,
  web: { mimeType: Platform.OS === 'web' ? webAudioMime() : 'audio/webm', bitsPerSecond: 64000 },
};

interface Props {
  userId?: string;
  wallets?: readonly { id: string; name: string }[];
  categories: { income: string[]; expense: string[] };
  disabled?: boolean;
  autoStart?: CaptureMode | 'library';
  initialReceipt?: ReceiptImage;
  focusedMode?: CaptureMode;
  onDraft: (draft: TransactionDraft, kind: CaptureMode) => void;
  onCancel?: () => void;
  onSwitchManual?: () => void;
}

export default function QuickCapture({ userId, wallets, categories, disabled, autoStart, initialReceipt, focusedMode, onDraft, onCancel, onSwitchManual }: Props) {
  const { colors, formatNumber } = useTheme();
  const recorder = useAudioRecorder(speechPreset);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [typing, setTyping] = useState(false);
  const [quotaStatus, setQuotaStatus] = useState<AiQuotaStatus | null>(null);
  const mounted = useRef(true);
  const started = useRef(false);
  const cancelled = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => () => {
    mounted.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  useEffect(() => {
    let active = true;
    getAiQuotaStatus(userId).then((status) => {
      if (!active || !mounted.current) return;
      setQuotaStatus(status);
      if (status.remaining <= 0) setTyping(true);
    }).catch(() => {});
    return () => { active = false; };
  }, [userId]);

  // One authored moment: the mic breathes while it listens.
  useEffect(() => {
    if (phase.name !== 'recording') return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.exp), useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => { loop.stop(); pulse.setValue(0); };
  }, [phase.name, pulse]);

  function cancelReading() {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase({ name: 'idle' });
  }

  async function read(kind: CaptureMode, load: () => Promise<{ mimeType: string; data: string }>) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase({ name: 'reading', kind });
    try {
      const updatedQuota = await consumeAiQuota(userId);
      if (mounted.current) setQuotaStatus(updatedQuota);
      const payload = await load();
      if (controller.signal.aborted || !mounted.current) return;
      const draft = await requestDraft(kind, payload, categories, controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setPhase({ name: 'idle' });
      onDraft(draft, kind);
    } catch (error) {
      if (controller.signal.aborted || error instanceof CaptureCancelledError || !mounted.current) return;
      if (error instanceof AiQuotaError) {
        setQuotaStatus(error.status);
        setPhase({ name: 'error', kind, message: error.message });
        if (error.reason === 'daily_limit') setTyping(true);
        return;
      }
      console.warn('[UangQ QuickCapture]', error);
      setPhase({ name: 'error', kind, message: error instanceof Error ? error.message : 'Gagal membaca. Isi manual saja.' });
      // A voice note that the server cannot read falls back to the on-device phrase reader.
      if (kind === 'voice') setTyping(true);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function pickReceipt(source: 'camera' | 'library') {
    if (disabled) return;
    if (quotaStatus && quotaStatus.remaining <= 0) {
      setTyping(true);
      return setPhase({
        name: 'error',
        kind: 'receipt',
        message: `Batas AI harian (${quotaStatus.limit}×) tercapai. Gunakan tulis/dikte kalimat lokal di bawah (0 kuota AI) atau isi manual.`,
      });
    }
    try {
      if (source === 'camera' && Platform.OS !== 'web') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) return setPhase({ name: 'error', kind: 'receipt', message: 'Izin kamera ditolak. Pilih foto dari galeri, atau isi manual.' });
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.85 };
      const result = Platform.OS === 'web' || source === 'library'
        ? await ImagePicker.launchImageLibraryAsync(options)
        : await ImagePicker.launchCameraAsync(options);
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      await read('receipt', () => receiptPayload(asset));
    } catch {
      if (mounted.current) setPhase({ name: 'error', kind: 'receipt', message: 'Kamera atau galeri tidak bisa dibuka di perangkat ini.' });
    }
  }

  async function startRecording() {
    if (disabled) return;
    if (quotaStatus && quotaStatus.remaining <= 0) {
      setTyping(true);
      return setPhase({
        name: 'error',
        kind: 'voice',
        message: `Batas AI harian (${quotaStatus.limit}×) tercapai. Gunakan tulis/dikte kalimat lokal di bawah (0 kuota AI).`,
      });
    }
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setTyping(true);
        return setPhase({ name: 'error', kind: 'voice', message: 'Izin mikrofon ditolak. Ketik kalimatnya di bawah, hasilnya sama.' });
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_RECORDING_MS / 1000 });
      cancelled.current = false;
      setTyping(false);
      setPhase({ name: 'recording' });
    } catch {
      setTyping(true);
      setPhase({ name: 'error', kind: 'voice', message: 'Mikrofon tidak bisa dimulai. Ketik kalimatnya di bawah.' });
    }
  }

  async function stopRecording(discard = false) {
    cancelled.current = discard;
    const previousWebUri = Platform.OS === 'web' ? recorder.uri : null;
    let stopTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        recorder.stop(),
        new Promise<void>((resolve) => { stopTimer = setTimeout(resolve, 4000); }),
      ]);
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
    } catch {
      // The recorder may already have stopped at its duration limit.
    } finally {
      if (stopTimer) clearTimeout(stopTimer);
    }
    if (discard) {
      if (focusedMode === 'voice' && onCancel) onCancel();
      else setPhase({ name: 'idle' });
      return;
    }
    const uri = recorder.uri;
    if (!uri || (previousWebUri && uri === previousWebUri)) {
      return setPhase({ name: 'error', kind: 'voice', message: 'Rekaman kosong. Coba lagi.' });
    }
    await read('voice', () => voicePayload(uri));
  }

  function readPhrase(phrase: string) {
    const draft = localDraft(phrase, categories, localDateKey(new Date()), wallets);
    setPhase({ name: 'idle' });
    setTyping(false);
    onDraft(draft, 'voice');
  }

  // The recorder stops itself at the limit; read what was captured.
  useEffect(() => {
    if (phase.name === 'recording' && !cancelled.current && !recorderState.isRecording && recorderState.durationMillis >= MAX_RECORDING_MS - 500) {
      void stopRecording();
    }
  }, [phase.name, recorderState.isRecording, recorderState.durationMillis]);

  useEffect(() => {
    if (started.current || disabled) return;
    if (initialReceipt) {
      started.current = true;
      void read('receipt', () => receiptPayload(initialReceipt));
      return;
    }
    if (!autoStart) return;
    started.current = true;
    if (autoStart === 'voice') {
      void startRecording();
      return;
    }
    if (Platform.OS !== 'web') {
      void pickReceipt(autoStart === 'library' ? 'library' : 'camera');
    }
  }, [autoStart, initialReceipt, disabled]);

  const seconds = Math.floor(recorderState.durationMillis / 1000);
  const busy = phase.name === 'reading' || phase.name === 'recording' || !!disabled;
  const remainingQuota = quotaStatus?.remaining ?? AI_DAILY_LIMIT;
  const quotaLimit = quotaStatus?.limit ?? AI_DAILY_LIMIT;
  const quotaExhausted = remainingQuota <= 0;
  const quotaPill = (
    <View
      style={[
        styles.quotaPill,
        {
          backgroundColor: quotaExhausted
            ? colors.redBg
            : remainingQuota <= 3
              ? 'rgba(217, 119, 6, 0.14)'
              : colors.accentSoft,
        },
      ]}
    >
      <Text
        style={[
          styles.quotaText,
          {
            color: quotaExhausted
              ? colors.red
              : remainingQuota <= 3
                ? (colors.dark ? '#FBBF24' : '#B45309')
                : colors.accent,
          },
        ]}
      >
        {`Kuota AI hari ini: ${remainingQuota}/${quotaLimit}`}
      </Text>
    </View>
  );

  if (phase.name === 'recording') {
    const ring = { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }], opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }) };
    return (
      <Card style={styles.recording}>
        <View style={styles.micStage}>
          <Animated.View style={[styles.ring, { backgroundColor: colors.accent }, ring]} />
          <LinearGradient colors={[colors.gradient[0], colors.gradient[2]]} style={styles.micBig}>
            <Mic size={34} color="#FFFFFF" strokeWidth={2.2} />
          </LinearGradient>
        </View>
        <Text accessibilityLiveRegion="polite" style={[styles.timer, { color: colors.textPrimary }]}>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          <Text style={[styles.timerMax, { color: colors.textMuted }]}> / 1:00</Text>
        </Text>
        <Text style={[styles.hint, styles.center, { color: colors.textSecondary }]}>Sebutkan keperluan dan nominalnya, misalnya{'\n'}“bayar parkir lima ribu pakai GoPay”.</Text>
        <View style={styles.recordActions}>
          <View style={styles.flex}><ActionButton label="Batal" variant="secondary" onPress={() => void stopRecording(true)} /></View>
          <View style={styles.flex2}>
            <ActionButton label="Selesai" onPress={() => void stopRecording()} icon={<Square size={14} color={colors.onAccent} fill={colors.onAccent} />} accessibilityHint="Berhenti merekam lalu baca isinya" />
          </View>
        </View>
      </Card>
    );
  }

  if (phase.name === 'reading') {
    return (
      <Card style={styles.readingRow}>
        <View style={[styles.readingIcon, { backgroundColor: colors.accentSoft }]}>
          {phase.kind === 'receipt' ? <ScanLine size={22} color={colors.accent} /> : <Mic size={22} color={colors.accent} />}
        </View>
        <View style={styles.flex}>
          <Text accessibilityLiveRegion="polite" style={[styles.readingTitle, { color: colors.textPrimary }]}>
            {phase.kind === 'receipt' ? 'Membaca struk…' : 'Mendengarkan rekaman…'}
          </Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>Biasanya beberapa detik.</Text>
        </View>
        <ActivityIndicator color={colors.accent} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Batalkan pembacaan"
          onPress={cancelReading}
          hitSlop={6}
          style={({ pressed }) => [styles.cancelRead, { backgroundColor: pressed ? colors.bgInput : colors.bgPrimary, borderColor: colors.border }]}
        >
          <Text style={[styles.cancelReadText, { color: colors.textSecondary }]}>Batal</Text>
        </Pressable>
      </Card>
    );
  }

  if (focusedMode === 'voice') {
    return (
      <View style={styles.wrap}>
        {quotaPill}
        {phase.name === 'error' && <InlineNotice message={phase.message} />}
        <ActionButton
          label="Rekam suara lagi"
          disabled={busy || quotaExhausted}
          onPress={() => void startRecording()}
          icon={<Mic size={18} color={colors.onAccent} />}
        />
        {typing || quotaExhausted ? (
          <Card style={styles.typing}>
            <Text style={[styles.typingTitle, { color: colors.textPrimary }]}>Tulis / dikte cepat (0 kuota AI)</Text>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>Dibaca langsung di perangkat ini, tanpa server. Mendukung 25rb, 18k, goceng, kemarin, & nama dompet.</Text>
            <PhraseDraft onSubmit={readPhrase} categories={categories} wallets={wallets} formatNumber={formatNumber} />
          </Card>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={styles.typeLink} hitSlop={6}>
            <Keyboard size={16} color={colors.accent} />
            <Text style={[styles.typeLinkText, { color: colors.accent }]}>Tulis / dikte cepat (0 kuota AI)</Text>
          </Pressable>
        )}
        {onSwitchManual && (
          <ActionButton
            label="Tulis manual"
            variant="secondary"
            disabled={busy}
            onPress={onSwitchManual}
            icon={<PenLine size={17} color={colors.textPrimary} />}
          />
        )}
      </View>
    );
  }

  if (focusedMode === 'receipt') {
    return (
      <View style={styles.wrap}>
        {quotaPill}
        {phase.name === 'error' && <InlineNotice message={phase.message} />}
        <ActionButton
          label={Platform.OS === 'web' ? 'Pilih atau foto nota' : 'Buka kamera'}
          disabled={busy || quotaExhausted}
          onPress={() => void pickReceipt('camera')}
          icon={<Camera size={18} color={colors.onAccent} />}
        />
        {Platform.OS !== 'web' && (
          <ActionButton
            label="Pilih nota dari galeri"
            variant="secondary"
            disabled={busy || quotaExhausted}
            onPress={() => void pickReceipt('library')}
            icon={<ImageUp size={18} color={colors.textPrimary} />}
          />
        )}
        {onSwitchManual && (
          <ActionButton
            label="Tulis manual"
            variant="secondary"
            disabled={busy}
            onPress={onSwitchManual}
            icon={<PenLine size={17} color={colors.textPrimary} />}
          />
        )}
        <Text style={[styles.privacy, { color: colors.textMuted }]}>Foto dikirim ke Google Gemini untuk dibaca, lalu tidak disimpan. Periksa hasilnya sebelum menyimpan.</Text>
      </View>
    );
  }

  const waiting = Platform.OS === 'web' && !!autoStart;
  const tile = (mode: CaptureMode, Icon: LucideIcon, label: string, sub: string, gradient: readonly [string, string], onPress: () => void) => {
    const asked = waiting && (autoStart === mode || (mode === 'receipt' && autoStart === 'library'));
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={sub}
        disabled={busy}
        onPress={onPress}
        style={({ pressed }) => [styles.tileWrap, { opacity: busy ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] }]}
      >
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.tile, asked && styles.tileAsked]}>
          <View style={styles.tileIcon}><Icon size={22} color="#FFFFFF" strokeWidth={2.2} /></View>
          <Text style={styles.tileLabel}>{label}</Text>
          <Text style={styles.tileSub}>{asked ? 'Ketuk untuk mulai' : sub}</Text>
        </LinearGradient>
      </Pressable>
    );
  };

  return (
    <View style={styles.wrap}>
      {quotaPill}
      <View style={styles.tiles}>
        {tile('voice', Mic, 'Rekam suara', 'Ucapkan transaksinya', [colors.gradient[0], '#7C3AED'], () => void startRecording())}
        {tile('receipt', Camera, 'Foto struk', Platform.OS === 'web' ? 'Kamera atau file' : 'Buka kamera', ['#047857', '#0F766E'], () => void pickReceipt('camera'))}
      </View>
      {Platform.OS !== 'web' && (
        <ActionButton label="Pilih struk dari galeri" variant="secondary" disabled={busy} onPress={() => void pickReceipt('library')} icon={<ImageUp size={18} color={colors.textPrimary} />} />
      )}
      {phase.name === 'error' && <InlineNotice message={phase.message} />}
      {typing || quotaExhausted ? (
        <Card style={styles.typing}>
          <Text style={[styles.typingTitle, { color: colors.textPrimary }]}>Tulis / dikte cepat (0 kuota AI)</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>Dibaca langsung di perangkat ini, tanpa server. Mendukung 25rb, 18k, goceng, kemarin, & nama dompet.</Text>
          <PhraseDraft onSubmit={readPhrase} categories={categories} wallets={wallets} formatNumber={formatNumber} />
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={styles.typeLink} hitSlop={6}>
          <Keyboard size={16} color={colors.accent} />
          <Text style={[styles.typeLinkText, { color: colors.accent }]}>Tulis / dikte cepat (0 kuota AI)</Text>
        </Pressable>
      )}
      <Text style={[styles.privacy, { color: colors.textMuted }]}>Foto dan rekaman dikirim ke Google Gemini untuk dibaca, lalu tidak disimpan. Periksa hasilnya sebelum menyimpan.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  quotaPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  quotaText: { fontFamily: fonts.semibold, fontSize: 12 },
  flex: { flex: 1 },
  flex2: { flex: 2 },
  center: { textAlign: 'center' },
  tiles: { flexDirection: 'row', gap: 12 },
  tileWrap: { flex: 1 },
  tile: { minHeight: 128, borderRadius: radius.card, padding: 14, gap: 3, justifyContent: 'flex-end', borderWidth: 3, borderColor: 'transparent' },
  tileAsked: { borderColor: 'rgba(255,255,255,0.85)' },
  tileIcon: { position: 'absolute', top: 14, left: 14, width: 42, height: 42, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  tileLabel: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 16 },
  tileSub: { color: 'rgba(255,255,255,0.92)', fontFamily: fonts.medium, fontSize: 12 },
  typeLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', minHeight: 36 },
  typeLinkText: { fontFamily: fonts.semibold, fontSize: 13.5 },
  typing: { gap: 8 },
  typingTitle: { fontFamily: fonts.bold, fontSize: 15 },
  privacy: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  recording: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  micStage: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 88, height: 88, borderRadius: 44 },
  micBig: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  timer: { fontFamily: fonts.display, fontSize: 32, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  timerMax: { fontFamily: fonts.semibold, fontSize: 16 },
  hint: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  recordActions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 4 },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 76 },
  readingIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  readingTitle: { fontFamily: fonts.bold, fontSize: 15 },
  cancelRead: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cancelReadText: { fontFamily: fonts.semibold, fontSize: 13.5 },
});
