import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import type { RecordingOptions } from 'expo-audio';
import { Camera, ImageUp, Keyboard, Mic, PenLine, ScanLine, Square } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { AI_DAILY_LIMIT, AiQuotaError, consumeAiQuota, getAiQuotaStatus } from '../lib/aiQuota';
import type { AiQuotaStatus } from '../lib/aiQuota';
import { CaptureCancelledError, receiptPayload, requestDraft, requestTextDraft, voicePayload } from '../lib/capture';
import type { ReceiptImage, TransactionDraft } from '../lib/capture';
import { localDraft } from '../lib/localDraft';
import { LOCAL_OCR_SUPPORTED, recognizeReceiptLocally } from '../lib/localOcr';
import { parseReceiptText } from '../lib/localReceiptParser';
import { localDateKey } from '../lib/transactionInput';
import { ActionButton, Card, InlineNotice } from './FinanceUI';
import PhraseDraft from './PhraseDraft';
import WebCameraCapture from './WebCameraCapture';
import { fonts, radius } from '../constants/type';

export type CaptureMode = 'receipt' | 'voice';
type Phase =
  | { name: 'idle' }
  | { name: 'camera' }
  | { name: 'recording' }
  | { name: 'listening' }
  | { name: 'reading'; kind: CaptureMode; local?: boolean }
  | { name: 'error'; kind: CaptureMode | null; message: string };

const MAX_RECORDING_MS = 60_000;

interface WebSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function browserRecognition(): (new () => WebSpeechRecognition) | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  const win = window as Window & {
    SpeechRecognition?: new () => WebSpeechRecognition;
    webkitSpeechRecognition?: new () => WebSpeechRecognition;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition;
}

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

export default function QuickCapture({
  userId,
  wallets,
  categories,
  disabled,
  autoStart,
  initialReceipt,
  focusedMode,
  onDraft,
  onCancel,
  onSwitchManual,
}: Props) {
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const recorder = useAudioRecorder(speechPreset);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [typing, setTyping] = useState(false);
  const [quotaStatus, setQuotaStatus] = useState<AiQuotaStatus | null>(null);
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [liveSpeech, setLiveSpeech] = useState('');

  const Recognition = browserRecognition();
  const hasLocalSpeech = Boolean(Recognition);

  const mounted = useRef(true);
  const started = useRef(false);
  const cancelled = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<WebSpeechRecognition | null>(null);
  const speechTextRef = useRef('');
  const speechCancelledRef = useRef(false);
  const speechHandledRef = useRef(false);
  const pulse = useRef(new Animated.Value(0)).current;

  function teardownRecognition(mode: 'stop' | 'abort') {
    const instance = recognitionRef.current;
    if (!instance) return;
    instance.onresult = null;
    instance.onerror = null;
    instance.onend = null;
    recognitionRef.current = null;
    try {
      if (mode === 'abort') instance.abort();
      else instance.stop();
    } catch {
      // Ignore browser speech stop errors.
    }
  }

  useEffect(() => () => {
    mounted.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
    speechCancelledRef.current = true;
    teardownRecognition('abort');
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

  // Breathing pulse while recording or listening on device.
  useEffect(() => {
    if (phase.name !== 'recording' && phase.name !== 'listening') return;
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.out(Easing.exp), useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => { loop.stop(); pulse.setValue(0); };
  }, [phase.name, pulse]);

  function cancelReading() {
    abortRef.current?.abort();
    abortRef.current = null;
    setOcrProgress(null);
    setPhase({ name: 'idle' });
  }

  async function readWithAi(
    kind: CaptureMode,
    loadDraft: (signal: AbortSignal) => Promise<TransactionDraft>,
    fallbackDraft?: TransactionDraft,
  ) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setOcrProgress(null);
    setPhase({ name: 'reading', kind, local: false });
    try {
      const updatedQuota = await consumeAiQuota(userId);
      if (mounted.current) setQuotaStatus(updatedQuota);
      const draft = await loadDraft(controller.signal);
      if (controller.signal.aborted || !mounted.current) return;
      setPhase({ name: 'idle' });
      setTyping(false);
      onDraft(draft, kind);
    } catch (error) {
      if (controller.signal.aborted || error instanceof CaptureCancelledError || !mounted.current) return;
      if (fallbackDraft) {
        setPhase({ name: 'idle' });
        setTyping(false);
        onDraft(fallbackDraft, kind);
        return;
      }
      if (error instanceof AiQuotaError) {
        setQuotaStatus(error.status);
        setPhase({ name: 'error', kind, message: error.message });
        if (error.reason === 'daily_limit') setTyping(true);
        return;
      }
      console.warn('[UangQ QuickCapture AI]', error);
      setPhase({
        name: 'error',
        kind,
        message: error instanceof Error ? error.message : 'Gagal membaca. Isi manual saja.',
      });
      if (kind === 'voice') setTyping(true);
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function readReceiptLocal(asset: ReceiptImage) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setOcrProgress(0);
    setPhase({ name: 'reading', kind: 'receipt', local: true });
    const canUseAi = (quotaStatus?.remaining ?? AI_DAILY_LIMIT) > 0;
    try {
      const text = await recognizeReceiptLocally(asset, {
        onProgress: (pct) => { if (mounted.current) setOcrProgress(pct); },
        signal: controller.signal,
      });
      if (controller.signal.aborted || !mounted.current) return;
      const draft = parseReceiptText(text ?? '', categories, localDateKey(new Date()), wallets);
      setOcrProgress(null);
      if ((draft.amount !== null && draft.confidence !== 'low') || !canUseAi) {
        setPhase({ name: 'idle' });
        onDraft(draft, 'receipt');
        return;
      }
      // Silent automatic fallback when local OCR cannot extract a confident total.
      await readWithAi('receipt', async (sig) => requestDraft('receipt', await receiptPayload(asset), categories, sig), draft);
    } catch (error) {
      if (controller.signal.aborted || error instanceof CaptureCancelledError || !mounted.current) return;
      console.warn('[UangQ LocalOCR]', error);
      setOcrProgress(null);
      if (canUseAi) {
        await readWithAi('receipt', async (sig) => requestDraft('receipt', await receiptPayload(asset), categories, sig));
        return;
      }
      setPhase({
        name: 'error',
        kind: 'receipt',
        message: 'Nota belum bisa dibaca. Coba ulangi dengan cahaya terang atau isi manual.',
      });
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  async function handleReceiptAsset(asset: ReceiptImage) {
    if (LOCAL_OCR_SUPPORTED) {
      await readReceiptLocal(asset);
      return;
    }
    if (quotaStatus && quotaStatus.remaining <= 0) {
      setTyping(true);
      setPhase({
        name: 'error',
        kind: 'receipt',
        message: 'Pembacaan otomatis sedang mencapai batas harian. Tulis kalimat di bawah atau isi manual.',
      });
      return;
    }
    await readWithAi('receipt', async (sig) => requestDraft('receipt', await receiptPayload(asset), categories, sig));
  }

  async function pickReceipt(source: 'camera' | 'library') {
    if (disabled) return;
    if (!LOCAL_OCR_SUPPORTED && quotaStatus && quotaStatus.remaining <= 0) {
      setTyping(true);
      return setPhase({
        name: 'error',
        kind: 'receipt',
        message: 'Pembacaan otomatis sedang mencapai batas harian. Tulis kalimat di bawah atau isi manual.',
      });
    }
    if (source === 'camera' && Platform.OS === 'web') {
      setPhase({ name: 'camera' });
      return;
    }
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) return setPhase({ name: 'error', kind: 'receipt', message: 'Izin kamera ditolak. Pilih foto dari galeri, atau isi manual.' });
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.85 };
      const result = source === 'library'
        ? await ImagePicker.launchImageLibraryAsync(options)
        : await ImagePicker.launchCameraAsync(options);
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      await handleReceiptAsset(asset);
    } catch {
      if (mounted.current) setPhase({ name: 'error', kind: 'receipt', message: 'Kamera atau galeri tidak bisa dibuka di perangkat ini.' });
    }
  }

  function startLocalSpeech() {
    if (!Recognition) return;
    teardownRecognition('abort');
    speechCancelledRef.current = false;
    speechHandledRef.current = false;
    speechTextRef.current = '';
    setLiveSpeech('');
    setTyping(false);

    const instance = new Recognition();
    instance.lang = 'id-ID';
    instance.interimResults = true;
    instance.continuous = true;

    instance.onresult = ({ results }) => {
      if (speechCancelledRef.current || !mounted.current) return;
      const joined = Array.from(results, (result) => result[0]?.transcript ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 300);
      speechTextRef.current = joined;
      setLiveSpeech(joined);
    };

    instance.onerror = ({ error: reason }) => {
      if (speechCancelledRef.current || speechHandledRef.current || !mounted.current) return;
      speechHandledRef.current = true;
      teardownRecognition('abort');
      if (reason === 'not-allowed' || reason === 'service-not-allowed') {
        setTyping(true);
        setPhase({ name: 'error', kind: 'voice', message: 'Izin mikrofon ditolak. Ketik kalimatnya di bawah, hasilnya sama.' });
      } else if ((quotaStatus?.remaining ?? AI_DAILY_LIMIT) > 0) {
        // Silently switch to audio recording fallback if local browser speech fails.
        void startRecording(true);
      } else {
        setTyping(true);
        setPhase({ name: 'error', kind: 'voice', message: 'Suara belum tertangkap di perangkat. Ketik kalimatnya di bawah.' });
      }
    };

    instance.onend = () => {
      if (speechCancelledRef.current || speechHandledRef.current || !mounted.current) return;
      speechHandledRef.current = true;
      recognitionRef.current = null;
      const capturedText = speechTextRef.current.trim();
      if (capturedText) {
        readPhrase(capturedText);
      } else {
        setTyping(true);
        setPhase({ name: 'error', kind: 'voice', message: 'Suara belum terdengar. Coba ucapkan lagi atau ketik di bawah.' });
      }
    };

    recognitionRef.current = instance;
    try {
      instance.start();
      setPhase({ name: 'listening' });
    } catch {
      recognitionRef.current = null;
      if ((quotaStatus?.remaining ?? AI_DAILY_LIMIT) > 0) {
        void startRecording(true);
      } else {
        setTyping(true);
        setPhase({ name: 'error', kind: 'voice', message: 'Dikte perangkat tidak dapat dimulai. Ketik kalimatnya di bawah.' });
      }
    }
  }

  function finishLocalSpeech() {
    if (speechHandledRef.current) return;
    speechHandledRef.current = true;
    teardownRecognition('stop');
    const capturedText = speechTextRef.current.trim();
    if (!capturedText) {
      setTyping(true);
      setPhase({ name: 'error', kind: 'voice', message: 'Suara belum terdengar. Coba lagi atau ketik di bawah.' });
      return;
    }
    readPhrase(capturedText);
  }

  function cancelLocalSpeech() {
    speechCancelledRef.current = true;
    speechHandledRef.current = true;
    teardownRecognition('abort');
    if (focusedMode === 'voice' && onCancel) onCancel();
    else setPhase({ name: 'idle' });
  }

  async function startRecording(forceAudioFallback = false) {
    if (disabled) return;
    if (hasLocalSpeech && !forceAudioFallback) {
      startLocalSpeech();
      return;
    }
    if (quotaStatus && quotaStatus.remaining <= 0) {
      setTyping(true);
      return setPhase({
        name: 'error',
        kind: 'voice',
        message: 'Pembacaan suara otomatis mencapai batas harian. Silakan tulis kalimat di bawah.',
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
    await readWithAi('voice', async (sig) => requestDraft('voice', await voicePayload(uri), categories, sig));
  }

  function readPhrase(phrase: string) {
    const draft = localDraft(phrase, categories, localDateKey(new Date()), wallets);
    const canUseAi = (quotaStatus?.remaining ?? AI_DAILY_LIMIT) > 0;
    if ((draft.amount !== null && draft.confidence !== 'low') || !canUseAi) {
      setPhase({ name: 'idle' });
      setTyping(false);
      onDraft(draft, 'voice');
      return;
    }
    // Silent fallback when local parser cannot confidently determine the transaction.
    void readWithAi('voice', (sig) => requestTextDraft(phrase, categories, sig), draft);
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
      void handleReceiptAsset(initialReceipt);
      return;
    }
    if (!autoStart) return;
    started.current = true;
    if (autoStart === 'voice') {
      void startRecording();
      return;
    }
    void pickReceipt(autoStart === 'library' ? 'library' : 'camera');
  }, [autoStart, initialReceipt, disabled]);

  const liveSpeechPreview = useMemo(() => {
    if (phase.name !== 'listening' || !liveSpeech.trim()) return null;
    return localDraft(liveSpeech, categories, localDateKey(new Date()), wallets);
  }, [phase.name, liveSpeech, categories, wallets]);

  const seconds = Math.floor(recorderState.durationMillis / 1000);
  const busy = phase.name === 'camera' || phase.name === 'reading' || phase.name === 'recording' || phase.name === 'listening' || !!disabled;
  const quotaExhausted = quotaStatus !== null && quotaStatus.remaining <= 0;

  if (phase.name === 'camera') {
    return (
      <WebCameraCapture
        onCapture={(asset) => {
          setPhase({ name: 'idle' });
          void handleReceiptAsset(asset);
        }}
        onPickGallery={() => {
          setPhase({ name: 'idle' });
          void pickReceipt('library');
        }}
        onCancel={() => {
          if (focusedMode === 'receipt' && onCancel) onCancel();
          else setPhase({ name: 'idle' });
        }}
      />
    );
  }

  if (phase.name === 'listening') {
    const ring = { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }], opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }) };
    return (
      <Card style={styles.recording}>
        <View style={styles.micStage}>
          <Animated.View style={[styles.ring, { backgroundColor: colors.green }, ring]} />
          <LinearGradient colors={['#047857', '#059669']} style={styles.micBig}>
            <Mic size={32} color="#FFFFFF" strokeWidth={2.2} />
          </LinearGradient>
        </View>
        <Text accessibilityLiveRegion="polite" style={[styles.readingTitle, { color: colors.textPrimary }]}>
          Mendengarkan…
        </Text>
        <Text style={[styles.transcriptBox, { color: liveSpeech ? colors.textPrimary : colors.textMuted, backgroundColor: colors.bgInput, borderColor: colors.border }]}>
          {liveSpeech || 'Silakan ucapkan transaksi, mis. “parkir goceng kemarin pakai GoPay”…'}
        </Text>
        {liveSpeechPreview && (
          <View style={[styles.livePreview, { backgroundColor: colors.greenBg }]}>
            <Text numberOfLines={1} style={[styles.livePreviewText, { color: colors.green }]}>
              {`${liveSpeechPreview.type === 'income' ? 'Pemasukan' : 'Pengeluaran'}${liveSpeechPreview.amount ? ` · Rp${formatNumber(liveSpeechPreview.amount)}` : ''}${liveSpeechPreview.category ? ` · ${liveSpeechPreview.category}` : ''}`}
            </Text>
          </View>
        )}
        <View style={styles.recordActions}>
          <View style={styles.flex}><ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={cancelLocalSpeech} /></View>
          <View style={styles.flex2}>
            <ActionButton
              size="sm"
              label="Selesai"
              disabled={!liveSpeech.trim()}
              onPress={finishLocalSpeech}
              icon={<Square size={13} color={colors.onAccent} fill={colors.onAccent} />}
            />
          </View>
        </View>
      </Card>
    );
  }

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
          <View style={styles.flex}><ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={() => void stopRecording(true)} /></View>
          <View style={styles.flex2}>
            <ActionButton size="sm" label="Selesai" onPress={() => void stopRecording()} icon={<Square size={13} color={colors.onAccent} fill={colors.onAccent} />} accessibilityHint="Berhenti merekam lalu baca isinya" />
          </View>
        </View>
      </Card>
    );
  }

  if (phase.name === 'reading') {
    return (
      <Card style={styles.readingRow}>
        <View style={[styles.readingIcon, { backgroundColor: phase.local ? colors.greenBg : colors.accentSoft }]}>
          {phase.kind === 'receipt'
            ? <ScanLine size={22} color={phase.local ? colors.green : colors.accent} />
            : <Mic size={22} color={colors.accent} />}
        </View>
        <View style={styles.flex}>
          <Text accessibilityLiveRegion="polite" style={[styles.readingTitle, { color: colors.textPrimary }]}>
            {phase.kind === 'receipt'
              ? `Membaca nota…${phase.local && ocrProgress !== null ? ` ${ocrProgress}%` : ''}`
              : 'Memproses suara…'}
          </Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Tunggu sebentar…
          </Text>
        </View>
        <ActivityIndicator color={phase.local ? colors.green : colors.accent} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Batalkan pembacaan"
          onPress={cancelReading}
          hitSlop={6}
          style={({ pressed }) => [styles.cancelRead, { backgroundColor: pressed ? colors.bgInput : colors.bgPrimary, borderColor: colors.border }]}
        >
          <Text style={[styles.cancelReadText, { color: colors.textSecondary }]}>{t('common_cancel')}</Text>
        </Pressable>
      </Card>
    );
  }

  if (focusedMode === 'voice') {
    const disablePrimaryVoice = busy || (!hasLocalSpeech && quotaExhausted);
    return (
      <View style={styles.wrap}>
        {phase.name === 'error' && <InlineNotice message={phase.message} />}
        <ActionButton
          label={t('capture_voice')}
          disabled={disablePrimaryVoice}
          onPress={() => void startRecording()}
          icon={<Mic size={18} color={colors.onAccent} />}
        />
        {typing || quotaExhausted ? (
          <Card style={styles.typing}>
            <Text style={[styles.typingTitle, { color: colors.textPrimary }]}>Tulis cepat dengan kalimat</Text>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>Mendukung format ringkas seperti 25rb, 18k, goceng, kemarin, & nama dompet.</Text>
            <PhraseDraft onSubmit={readPhrase} categories={categories} wallets={wallets} formatNumber={formatNumber} />
          </Card>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={styles.typeLink} hitSlop={6}>
            <Keyboard size={16} color={colors.accent} />
            <Text style={[styles.typeLinkText, { color: colors.accent }]}>Tulis cepat dengan kalimat</Text>
          </Pressable>
        )}
        {onSwitchManual && (
          <ActionButton
            size="sm"
            label={t('capture_manual')}
            variant="secondary"
            disabled={busy}
            onPress={onSwitchManual}
            icon={<PenLine size={16} color={colors.textPrimary} />}
          />
        )}
      </View>
    );
  }

  if (focusedMode === 'receipt') {
    const disableReceiptPick = busy || (!LOCAL_OCR_SUPPORTED && quotaExhausted);
    return (
      <View style={styles.wrap}>
        {phase.name === 'error' && <InlineNotice message={phase.message} />}
        <ActionButton
          label={t('qc_openCamera')}
          disabled={disableReceiptPick}
          onPress={() => void pickReceipt('camera')}
          icon={<Camera size={18} color={colors.onAccent} />}
        />
        <ActionButton
          size="sm"
          label={t('qc_uploadGallery')}
          variant="secondary"
          disabled={disableReceiptPick}
          onPress={() => void pickReceipt('library')}
          icon={<ImageUp size={17} color={colors.textPrimary} />}
        />
        {onSwitchManual && (
          <ActionButton
            size="sm"
            label={t('capture_manual')}
            variant="secondary"
            disabled={busy}
            onPress={onSwitchManual}
            icon={<PenLine size={16} color={colors.textPrimary} />}
          />
        )}
        <Text style={[styles.privacy, { color: colors.textMuted }]}>
          Diproses di perangkat terlebih dahulu. Periksa hasilnya sebelum menyimpan.
        </Text>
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
      <View style={styles.tiles}>
        {tile('voice', Mic, t('capture_voice'), 'Ucapkan transaksinya', [colors.gradient[0], '#7C3AED'], () => void startRecording())}
        {tile('receipt', Camera, t('capture_receipt'), 'Buka kamera', ['#047857', '#0F766E'], () => void pickReceipt('camera'))}
      </View>
      <ActionButton size="sm" label={t('qc_uploadGallery')} variant="secondary" disabled={busy} onPress={() => void pickReceipt('library')} icon={<ImageUp size={17} color={colors.textPrimary} />} />
      {phase.name === 'error' && <InlineNotice message={phase.message} />}
      {typing || quotaExhausted ? (
        <Card style={styles.typing}>
          <Text style={[styles.typingTitle, { color: colors.textPrimary }]}>Tulis cepat dengan kalimat</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>Mendukung format ringkas seperti 25rb, 18k, goceng, kemarin, & nama dompet.</Text>
          <PhraseDraft onSubmit={readPhrase} categories={categories} wallets={wallets} formatNumber={formatNumber} />
        </Card>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={styles.typeLink} hitSlop={6}>
          <Keyboard size={16} color={colors.accent} />
          <Text style={[styles.typeLinkText, { color: colors.accent }]}>Tulis cepat dengan kalimat</Text>
        </Pressable>
      )}
      <Text style={[styles.privacy, { color: colors.textMuted }]}>
        Diproses di perangkat terlebih dahulu. Periksa hasilnya sebelum menyimpan.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  quotaPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  quotaText: { fontFamily: fonts.semibold, fontSize: 12 },
  flex: { flex: 1 },
  flex2: { flex: 2 },
  center: { textAlign: 'center' },
  tiles: { flexDirection: 'row', gap: 10 },
  tileWrap: { flex: 1 },
  tile: { minHeight: 118, borderRadius: radius.card, padding: 13, gap: 3, justifyContent: 'flex-end', borderWidth: 3, borderColor: 'transparent' },
  tileAsked: { borderColor: 'rgba(255,255,255,0.85)' },
  tileIcon: { position: 'absolute', top: 12, left: 12, width: 38, height: 38, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  tileLabel: { color: '#FFFFFF', fontFamily: fonts.bold, fontSize: 15.5 },
  tileSub: { color: 'rgba(255,255,255,0.92)', fontFamily: fonts.medium, fontSize: 12 },
  typeLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', minHeight: 34 },
  typeLinkText: { fontFamily: fonts.semibold, fontSize: 13 },
  typing: { gap: 8 },
  typingTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  privacy: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  recording: { alignItems: 'center', gap: 10, paddingVertical: 18 },
  micStage: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 78, height: 78, borderRadius: 39 },
  micBig: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center' },
  transcriptBox: { alignSelf: 'stretch', borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, minHeight: 54 },
  livePreview: { alignSelf: 'stretch', borderRadius: radius.control, paddingHorizontal: 10, paddingVertical: 6 },
  livePreviewText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  timer: { fontFamily: fonts.display, fontSize: 30, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  timerMax: { fontFamily: fonts.semibold, fontSize: 15 },
  hint: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18 },
  recordActions: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 4 },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 72 },
  readingIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  readingTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  cancelRead: { minHeight: 38, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cancelReadText: { fontFamily: fonts.semibold, fontSize: 13 },
});
