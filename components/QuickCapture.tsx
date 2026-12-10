import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import {
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import type { RecordingOptions } from 'expo-audio';
import {
  Camera,
  Check,
  ImageUp,
  Keyboard,
  Maximize2,
  Mic,
  Pause,
  PenLine,
  Play,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ScanLine,
  Sparkles,
  Square,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { AI_DAILY_LIMIT, AiQuotaError, consumeAiQuota, getAiQuotaStatus } from '../lib/aiQuota';
import type { AiQuotaStatus } from '../lib/aiQuota';
import { CaptureCancelledError, receiptPayload, requestDraft, requestTextDraft, voicePayload } from '../lib/capture';
import type { ReceiptImage, TransactionDraft } from '../lib/capture';
import {
  checkReceiptResolution,
  formatRecordingClock,
  isSilenceWarning,
  nextRotationDeg,
  pushMeteringSample,
  resolvePermissionModalState,
} from '../lib/captureHelpers';
import type { RotationDegrees } from '../lib/captureHelpers';
import { tapLight } from '../lib/haptics';
import { localDraft, parseMultiLocalDraft } from '../lib/localDraft';
import { LOCAL_OCR_SUPPORTED, recognizeReceiptLocally } from '../lib/localOcr';
import { parseReceiptText } from '../lib/localReceiptParser';
import { localDateKey } from '../lib/transactionInput';
import { ActionButton, Card, InlineNotice } from './FinanceUI';
import PermissionModal from './PermissionModal';
import type { PermissionKind, PermissionPromptMode } from './PermissionModal';
import PhraseDraft from './PhraseDraft';
import ReceiptLightboxModal from './ReceiptLightboxModal';
import VoiceAudioPreview from './VoiceAudioPreview';
import WebCameraCapture from './WebCameraCapture';
import { fonts, radius } from '../constants/type';

export type CaptureMode = 'receipt' | 'voice';

export interface CaptureMeta {
  receipt?: ReceiptImage;
  audioUri?: string;
  audioDurationMs?: number;
  waveform?: number[];
}

type Phase =
  | { name: 'idle' }
  | { name: 'camera' }
  | { name: 'receipt_preview'; asset: ReceiptImage; rotation: RotationDegrees; source: 'camera' | 'library' }
  | { name: 'recording' }
  | { name: 'listening' }
  | { name: 'reading'; kind: CaptureMode; local?: boolean }
  | { name: 'error'; kind: CaptureMode | null; message: string };

interface StoredAudio {
  uri: string;
  durationMs: number;
  waveform: number[];
}

const MAX_RECORDING_MS = 60_000;
const WAVEFORM_BARS = 24;
const VOICE_EXAMPLES = [
  'Kopi 18rb dan parkir 5rb pakai GoPay',
  'Makan siang 35rb kemarin',
  'Gaji 5jt masuk BCA',
] as const;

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
  isMeteringEnabled: true,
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
  onDraft: (draft: TransactionDraft, kind: CaptureMode, meta?: CaptureMeta) => void;
  onMultiDraft?: (drafts: TransactionDraft[], kind: CaptureMode) => void;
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
  onMultiDraft,
  onCancel,
  onSwitchManual,
}: Props) {
  const { colors, formatNumber } = useTheme();
  const { t } = useLanguage();
  const recorder = useAudioRecorder(speechPreset);
  const recorderState = useAudioRecorderState(recorder, 120);

  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [typing, setTyping] = useState(false);
  const [seedPhrase, setSeedPhrase] = useState('');
  const [quotaStatus, setQuotaStatus] = useState<AiQuotaStatus | null>(null);
  const [ocrProgress, setOcrProgress] = useState<number | null>(null);
  const [liveSpeech, setLiveSpeech] = useState('');
  const [paused, setPaused] = useState(false);
  const [waveformSamples, setWaveformSamples] = useState<number[]>([]);
  const [lastAudio, setLastAudio] = useState<StoredAudio | null>(null);
  const [lastReceipt, setLastReceipt] = useState<ReceiptImage | null>(null);
  const [previewLightboxOpen, setPreviewLightboxOpen] = useState(false);
  const [permModal, setPermModal] = useState<{ kind: PermissionKind; mode: PermissionPromptMode } | null>(null);
  const [permBusy, setPermBusy] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const Recognition = browserRecognition();
  const hasLocalSpeech = Boolean(Recognition);

  const mounted = useRef(true);
  const started = useRef(false);
  const cancelled = useRef(false);
  const stoppingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<WebSpeechRecognition | null>(null);
  const speechTextRef = useRef('');
  const speechCancelledRef = useRef(false);
  const speechHandledRef = useRef(false);
  const pulse = useRef(new Animated.Value(0)).current;
  const scanLineAnim = useRef(new Animated.Value(0)).current;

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

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
  }, []);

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

  // Breathing pulse while recording or listening.
  useEffect(() => {
    if (reduceMotion || paused || (phase.name !== 'recording' && phase.name !== 'listening')) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.exp),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [phase.name, paused, reduceMotion, pulse]);

  // Animated horizontal scan line when reading a receipt photo.
  useEffect(() => {
    if (reduceMotion || phase.name !== 'reading' || phase.kind !== 'receipt') {
      scanLineAnim.setValue(0.5);
      return;
    }
    scanLineAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scanLineAnim, {
          toValue: 1,
          duration: 1350,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(scanLineAnim, {
          toValue: 0,
          duration: 1350,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [phase, reduceMotion, scanLineAnim]);

  // Sample real audio metering while recording.
  useEffect(() => {
    if (phase.name !== 'recording' || paused) return;
    const sampleDb = recorderState.metering ?? (Platform.OS === 'web' ? -28 : undefined);
    setWaveformSamples((prev) => pushMeteringSample(prev, sampleDb, WAVEFORM_BARS));
  }, [phase.name, paused, recorderState.durationMillis, recorderState.metering]);

  // Automatically re-check permission when the user returns from device Settings.
  useEffect(() => {
    if (!permModal) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' || !mounted.current) return;
      void recheckPermission();
    });
    return () => sub.remove();
  }, [permModal]);

  function cancelReading() {
    abortRef.current?.abort();
    abortRef.current = null;
    setOcrProgress(null);
    if (lastReceipt && phase.name === 'reading' && phase.kind === 'receipt') {
      setPhase({
        name: 'receipt_preview',
        asset: lastReceipt,
        rotation: lastReceipt.rotation ?? 0,
        source: 'library',
      });
      return;
    }
    setPhase({ name: 'idle' });
  }

  async function readWithAi(
    kind: CaptureMode,
    loadDraft: (signal: AbortSignal) => Promise<TransactionDraft>,
    fallbackDraft?: TransactionDraft,
    meta?: CaptureMeta,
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
      onDraft(draft, kind, meta);
    } catch (error) {
      if (controller.signal.aborted || error instanceof CaptureCancelledError || !mounted.current) return;
      if (fallbackDraft) {
        setPhase({ name: 'idle' });
        setTyping(false);
        onDraft(fallbackDraft, kind, meta);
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
    const meta: CaptureMeta = { receipt: asset };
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
        onDraft(draft, 'receipt', meta);
        return;
      }
      await readWithAi('receipt', async (sig) => requestDraft('receipt', await receiptPayload(asset), categories, sig), draft, meta);
    } catch (error) {
      if (controller.signal.aborted || error instanceof CaptureCancelledError || !mounted.current) return;
      console.warn('[UangQ LocalOCR]', error);
      setOcrProgress(null);
      if (canUseAi) {
        await readWithAi('receipt', async (sig) => requestDraft('receipt', await receiptPayload(asset), categories, sig), undefined, meta);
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
    setLastReceipt(asset);
    const meta: CaptureMeta = { receipt: asset };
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
    await readWithAi('receipt', async (sig) => requestDraft('receipt', await receiptPayload(asset), categories, sig), undefined, meta);
  }

  function enterReceiptPreview(asset: ReceiptImage, source: 'camera' | 'library') {
    const cleanAsset: ReceiptImage = { ...asset, rotation: asset.rotation ?? 0 };
    setLastReceipt(cleanAsset);
    setPhase({
      name: 'receipt_preview',
      asset: cleanAsset,
      rotation: cleanAsset.rotation ?? 0,
      source,
    });
  }

  async function launchCameraFlow() {
    try {
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.85 };
      const result = await ImagePicker.launchCameraAsync(options);
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      enterReceiptPreview({ uri: asset.uri, width: asset.width, height: asset.height }, 'camera');
    } catch {
      if (mounted.current) setPhase({ name: 'error', kind: 'receipt', message: 'Kamera tidak bisa dibuka di perangkat ini.' });
    }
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
        const perm = await ImagePicker.getCameraPermissionsAsync();
        if (!perm.granted) {
          setPermModal({ kind: 'camera', mode: resolvePermissionModalState(perm) as PermissionPromptMode });
          return;
        }
        await launchCameraFlow();
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      const asset = result.assets?.[0];
      if (result.canceled || !asset) return;
      enterReceiptPreview({ uri: asset.uri, width: asset.width, height: asset.height }, 'library');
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
        setPhase({ name: 'idle' });
        setPermModal({ kind: 'microphone', mode: 'settings' });
      } else if ((quotaStatus?.remaining ?? AI_DAILY_LIMIT) > 0) {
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

  async function beginAudioRecording() {
    try {
      const currentStatus = recorder.getStatus();
      if (currentStatus.isRecording || currentStatus.canRecord) {
        await recorder.stop().catch(() => {});
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      cancelled.current = false;
      stoppingRef.current = false;
      setPaused(false);
      setWaveformSamples([]);
      setTyping(false);
      tapLight();
      setPhase({ name: 'recording' });
    } catch {
      setTyping(true);
      setPhase({ name: 'error', kind: 'voice', message: 'Mikrofon tidak bisa dimulai. Ketik kalimatnya di bawah.' });
    }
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
      const perm = await getRecordingPermissionsAsync();
      if (!perm.granted) {
        const nextMode = resolvePermissionModalState(perm);
        setPermModal({ kind: 'microphone', mode: nextMode === 'settings' ? 'settings' : 'ask' });
        return;
      }
      await beginAudioRecording();
    } catch {
      setTyping(true);
      setPhase({ name: 'error', kind: 'voice', message: 'Mikrofon tidak bisa diakses. Ketik kalimatnya di bawah.' });
    }
  }

  async function handleAllowPermission() {
    if (!permModal || permBusy) return;
    const currentKind = permModal.kind;
    setPermBusy(true);
    try {
      if (currentKind === 'microphone') {
        if (Platform.OS === 'web' && hasLocalSpeech && permModal.mode === 'settings') {
          setPermModal(null);
          startLocalSpeech();
          return;
        }
        const res = await requestRecordingPermissionsAsync();
        if (res.granted) {
          setPermModal(null);
          await beginAudioRecording();
          return;
        }
        setPermModal({
          kind: 'microphone',
          mode: resolvePermissionModalState(res) === 'settings' ? 'settings' : 'ask',
        });
        return;
      }

      const res = await ImagePicker.requestCameraPermissionsAsync();
      if (res.granted) {
        setPermModal(null);
        await launchCameraFlow();
        return;
      }
      setPermModal({
        kind: 'camera',
        mode: resolvePermissionModalState(res) === 'settings' ? 'settings' : 'ask',
      });
    } finally {
      if (mounted.current) setPermBusy(false);
    }
  }

  async function recheckPermission() {
    if (!permModal || permBusy) return;
    const currentKind = permModal.kind;
    setPermBusy(true);
    try {
      if (currentKind === 'microphone') {
        const perm = await getRecordingPermissionsAsync();
        if (perm.granted) {
          setPermModal(null);
          await beginAudioRecording();
        } else {
          setPermModal({
            kind: 'microphone',
            mode: resolvePermissionModalState(perm) === 'settings' ? 'settings' : 'ask',
          });
        }
        return;
      }

      const perm = await ImagePicker.getCameraPermissionsAsync();
      if (perm.granted) {
        setPermModal(null);
        await launchCameraFlow();
      } else {
        setPermModal({
          kind: 'camera',
          mode: resolvePermissionModalState(perm) === 'settings' ? 'settings' : 'ask',
        });
      }
    } finally {
      if (mounted.current) setPermBusy(false);
    }
  }

  function handlePermissionFallback() {
    if (!permModal) return;
    const kind = permModal.kind;
    setPermModal(null);
    if (kind === 'microphone') {
      setTyping(true);
      setPhase({ name: 'idle' });
    } else {
      void pickReceipt('library');
    }
  }

  function togglePauseRecording() {
    if (phase.name !== 'recording') return;
    tapLight();
    if (paused) {
      recorder.record();
      setPaused(false);
    } else {
      recorder.pause();
      setPaused(true);
    }
  }

  async function stopRecording(discard = false) {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    cancelled.current = discard;
    setPaused(false);
    const previousWebUri = Platform.OS === 'web' ? recorder.uri : null;
    const capturedDurationMs = Math.max(recorderState.durationMillis, recorder.getStatus().durationMillis || 0);
    const capturedWaveform = [...waveformSamples];

    let stopTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        recorder.stop(),
        new Promise<void>((resolve) => { stopTimer = setTimeout(resolve, 4000); }),
      ]);
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    } catch {
      // Recorder may already have stopped.
    } finally {
      if (stopTimer) clearTimeout(stopTimer);
      stoppingRef.current = false;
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
    if (capturedDurationMs < 400) {
      return setPhase({ name: 'error', kind: 'voice', message: 'Rekaman terlalu singkat. Coba tahan sedikit lebih lama.' });
    }
    const stored: StoredAudio = { uri, durationMs: capturedDurationMs, waveform: capturedWaveform };
    setLastAudio(stored);
    await readWithAi(
      'voice',
      async (sig) => requestDraft('voice', await voicePayload(uri), categories, sig),
      undefined,
      { audioUri: uri, audioDurationMs: capturedDurationMs, waveform: capturedWaveform },
    );
  }

  function retryLastAudio() {
    if (!lastAudio) return;
    tapLight();
    void readWithAi(
      'voice',
      async (sig) => requestDraft('voice', await voicePayload(lastAudio.uri), categories, sig),
      undefined,
      { audioUri: lastAudio.uri, audioDurationMs: lastAudio.durationMs, waveform: lastAudio.waveform },
    );
  }

  function readPhrase(phrase: string) {
    if (onMultiDraft) {
      const multi = parseMultiLocalDraft(phrase, categories, localDateKey(new Date()), wallets);
      if (multi.length >= 2) {
        setPhase({ name: 'idle' });
        setTyping(false);
        onMultiDraft(multi, 'voice');
        return;
      }
    }
    const draft = localDraft(phrase, categories, localDateKey(new Date()), wallets);
    const canUseAi = (quotaStatus?.remaining ?? AI_DAILY_LIMIT) > 0;
    if ((draft.amount !== null && draft.confidence !== 'low') || !canUseAi) {
      setPhase({ name: 'idle' });
      setTyping(false);
      onDraft(draft, 'voice');
      return;
    }
    void readWithAi('voice', (sig) => requestTextDraft(phrase, categories, sig), draft);
  }

  // Stop cleanly once max duration (60s) is reached.
  useEffect(() => {
    if (phase.name === 'recording' && !paused && !cancelled.current && recorderState.durationMillis >= MAX_RECORDING_MS) {
      void stopRecording(false);
    }
  }, [phase.name, paused, recorderState.durationMillis]);

  useEffect(() => {
    if (started.current || disabled) return;
    if (initialReceipt) {
      started.current = true;
      enterReceiptPreview(initialReceipt, 'library');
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

  const busy = phase.name === 'camera' || phase.name === 'reading' || phase.name === 'recording' || phase.name === 'listening' || !!disabled;
  const quotaExhausted = quotaStatus !== null && quotaStatus.remaining <= 0;
  const showSilenceHint = phase.name === 'recording' && !paused && isSilenceWarning(waveformSamples, recorderState.durationMillis);

  const renderPermissionModal = (
    <PermissionModal
      visible={Boolean(permModal)}
      kind={permModal?.kind ?? 'microphone'}
      mode={permModal?.mode ?? 'ask'}
      busy={permBusy}
      onAllow={() => void handleAllowPermission()}
      onOpenSettings={() => { void Linking.openSettings().catch(() => {}); }}
      onRecheck={() => void recheckPermission()}
      onFallback={handlePermissionFallback}
      onClose={() => setPermModal(null)}
    />
  );

  if (phase.name === 'camera') {
    return (
      <>
        <WebCameraCapture
          onCapture={(asset) => {
            enterReceiptPreview(asset, 'camera');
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
        {renderPermissionModal}
      </>
    );
  }

  if (phase.name === 'receipt_preview') {
    const lowRes = checkReceiptResolution(phase.asset.width, phase.asset.height) === 'low';
    const previewAsset: ReceiptImage = { ...phase.asset, rotation: phase.rotation };
    return (
      <>
        <Card style={styles.previewCard}>
          <View style={styles.previewHead}>
            <Text accessibilityRole="header" style={[styles.readingTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
              {t('receipt_previewTitle')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common_cancel')}
              onPress={() => {
                tapLight();
                if (focusedMode === 'receipt' && onCancel) onCancel();
                else setPhase({ name: 'idle' });
              }}
              style={[styles.cancelRead, { backgroundColor: colors.bgInput, borderColor: colors.border }]}
            >
              <Text style={[styles.cancelReadText, { color: colors.textSecondary, fontFamily: colors.fontSemibold }]}>
                {t('common_cancel')}
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('receipt_zoom')}
            onPress={() => { tapLight(); setPreviewLightboxOpen(true); }}
            style={styles.previewStage}
          >
            <Image
              source={{ uri: phase.asset.uri }}
              resizeMode="contain"
              style={[
                styles.previewImage,
                phase.rotation ? { transform: [{ rotate: `${phase.rotation}deg` }] } : null,
              ]}
            />
            <View style={styles.zoomBadge}>
              <Maximize2 size={14} color="#FFFFFF" />
              <Text style={styles.zoomBadgeText}>{t('receipt_zoom')}</Text>
            </View>
          </Pressable>

          {lowRes && <InlineNotice tone="info" message={t('receipt_lowResWarn')} />}

          <View style={styles.previewTools}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('receipt_rotate')}
              onPress={() => {
                tapLight();
                setPhase({ ...phase, rotation: nextRotationDeg(phase.rotation) });
              }}
              style={({ pressed }) => [
                styles.toolBtn,
                {
                  backgroundColor: pressed ? colors.accentSoft : colors.bgInput,
                  borderColor: colors.border,
                  borderRadius: colors.controlRadius,
                },
              ]}
            >
              <RotateCw size={16} color={colors.accent} />
              <Text style={[styles.toolBtnText, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                {t('receipt_rotate')}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('receipt_zoom')}
              onPress={() => { tapLight(); setPreviewLightboxOpen(true); }}
              style={({ pressed }) => [
                styles.toolBtn,
                {
                  backgroundColor: pressed ? colors.accentSoft : colors.bgInput,
                  borderColor: colors.border,
                  borderRadius: colors.controlRadius,
                },
              ]}
            >
              <Maximize2 size={16} color={colors.accent} />
              <Text style={[styles.toolBtnText, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                {t('receipt_zoom')}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('receipt_retake')}
              onPress={() => {
                tapLight();
                void pickReceipt(phase.source);
              }}
              style={({ pressed }) => [
                styles.toolBtn,
                {
                  backgroundColor: pressed ? colors.accentSoft : colors.bgInput,
                  borderColor: colors.border,
                  borderRadius: colors.controlRadius,
                },
              ]}
            >
              {phase.source === 'camera'
                ? <Camera size={16} color={colors.textPrimary} />
                : <ImageUp size={16} color={colors.textPrimary} />}
              <Text style={[styles.toolBtnText, { color: colors.textPrimary, fontFamily: colors.fontSemibold }]}>
                {t('receipt_retake')}
              </Text>
            </Pressable>
          </View>

          <ActionButton
            label={t('receipt_scanNow')}
            onPress={() => {
              tapLight();
              void handleReceiptAsset(previewAsset);
            }}
            icon={<ScanLine size={18} color={colors.onAccent} />}
          />
        </Card>
        <ReceiptLightboxModal
          visible={previewLightboxOpen}
          receipt={previewAsset}
          onRotate={() => setPhase({ ...phase, rotation: nextRotationDeg(phase.rotation) })}
          onClose={() => setPreviewLightboxOpen(false)}
        />
        {renderPermissionModal}
      </>
    );
  }

  if (phase.name === 'listening') {
    const ring = {
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.65] }) }],
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] }),
    };
    const hasAmt = Boolean(liveSpeechPreview?.amount);
    const hasCat = Boolean(liveSpeechPreview?.category);
    const hasContext = Boolean(liveSpeechPreview?.walletId || liveSpeechPreview?.date);

    return (
      <>
        <Card style={styles.recording}>
          <View style={styles.micStage}>
            {!reduceMotion && <Animated.View style={[styles.ring, { backgroundColor: colors.green }, ring]} />}
            <LinearGradient colors={['#047857', '#059669']} style={styles.micBig}>
              <Mic size={32} color="#FFFFFF" strokeWidth={2.2} />
            </LinearGradient>
          </View>
          <Text accessibilityLiveRegion="polite" style={[styles.readingTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
            Mendengarkan…
          </Text>
          <Text style={[styles.transcriptBox, { color: liveSpeech ? colors.textPrimary : colors.textMuted, backgroundColor: colors.bgInput, borderColor: colors.border }]}>
            {liveSpeech || 'Silakan ucapkan transaksi, mis. “parkir goceng kemarin pakai GoPay”…'}
          </Text>

          <View style={styles.cuePillsRow}>
            {[
              [t('voice_tipAmount'), hasAmt],
              [t('voice_tipItem'), hasCat || liveSpeech.trim().length > 3],
              [t('voice_tipWalletDate'), hasContext],
            ].map(([labelText, lit]) => (
              <View
                key={String(labelText)}
                style={[
                  styles.cuePill,
                  {
                    backgroundColor: lit ? colors.greenBg : colors.bgInput,
                    borderColor: lit ? colors.green : colors.border,
                  },
                ]}
              >
                {Boolean(lit) && <Check size={12} color={colors.green} strokeWidth={3} />}
                <Text style={[styles.cuePillText, { color: lit ? colors.green : colors.textSecondary, fontFamily: colors.fontSemibold }]}>
                  {String(labelText)}
                </Text>
              </View>
            ))}
          </View>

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
                label={t('voice_processNow')}
                disabled={!liveSpeech.trim()}
                onPress={finishLocalSpeech}
                icon={<Square size={13} color={colors.onAccent} fill={colors.onAccent} />}
              />
            </View>
          </View>
        </Card>
        {renderPermissionModal}
      </>
    );
  }

  if (phase.name === 'recording') {
    const ring = {
      transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.65] }) }],
      opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0] }),
    };
    const barsToRender = Array.from({ length: WAVEFORM_BARS }, (_, idx) => {
      if (reduceMotion) return 0.42;
      const offset = WAVEFORM_BARS - waveformSamples.length;
      return idx >= offset ? waveformSamples[idx - offset] : 0.14;
    });

    return (
      <>
        <Card style={styles.recording}>
          <View style={styles.micStage}>
            {!reduceMotion && !paused && <Animated.View style={[styles.ring, { backgroundColor: colors.accent }, ring]} />}
            <LinearGradient
              colors={paused ? [colors.textMuted, colors.textSecondary] : [colors.gradient[0], colors.gradient[2]]}
              style={styles.micBig}
            >
              {paused ? <Pause size={30} color="#FFFFFF" /> : <Mic size={34} color="#FFFFFF" strokeWidth={2.2} />}
            </LinearGradient>
          </View>

          <Text accessibilityLiveRegion="polite" style={[styles.timer, { color: paused ? colors.textSecondary : colors.textPrimary }]}>
            {formatRecordingClock(recorderState.durationMillis)}
            <Text style={[styles.timerMax, { color: colors.textMuted }]}> / 1:00</Text>
          </Text>

          {paused && (
            <View style={[styles.pausedPill, { backgroundColor: colors.warningBg }]}>
              <Text style={[styles.cuePillText, { color: colors.warning, fontFamily: colors.fontBold }]}>{t('voice_paused')}</Text>
            </View>
          )}

          {/* Live metering waveform */}
          <View style={[styles.waveformStage, { backgroundColor: colors.bgInput, borderColor: colors.border, borderRadius: colors.controlRadius }]} accessible={false}>
            {barsToRender.map((amp, i) => (
              <View
                key={i}
                style={[
                  styles.waveBar,
                  {
                    height: Math.max(6, Math.round(6 + amp * 30)),
                    backgroundColor: paused ? colors.textMuted : amp > 0.2 ? colors.accent : colors.border,
                  },
                ]}
              />
            ))}
          </View>

          {showSilenceHint ? (
            <View style={[styles.silencePill, { backgroundColor: colors.warningBg }]}>
              <Text style={[styles.silenceText, { color: colors.warning, fontFamily: colors.fontMedium }]}>
                {t('voice_silenceHint')}
              </Text>
            </View>
          ) : (
            <Text style={[styles.hint, styles.center, { color: colors.textSecondary }]}>
              Sebutkan keperluan, nominal, dan dompetnya, misalnya “kopi 18 ribu pakai GoPay”.
            </Text>
          )}

          <View style={styles.cuePillsRow}>
            {[t('voice_tipAmount'), t('voice_tipItem'), t('voice_tipWalletDate')].map((cue) => (
              <View key={cue} style={[styles.cuePill, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
                <Text style={[styles.cuePillText, { color: colors.textSecondary, fontFamily: colors.fontMedium }]}>{cue}</Text>
              </View>
            ))}
          </View>

          <View style={styles.recordActions}>
            <View style={styles.flex}>
              <ActionButton size="sm" label={t('common_cancel')} variant="secondary" onPress={() => void stopRecording(true)} />
            </View>
            <View style={styles.flex}>
              <ActionButton
                size="sm"
                label={paused ? t('voice_resume') : t('voice_pause')}
                variant="secondary"
                onPress={togglePauseRecording}
                icon={paused ? <Play size={14} color={colors.textPrimary} /> : <Pause size={14} color={colors.textPrimary} />}
              />
            </View>
            <View style={styles.flex2}>
              <ActionButton
                size="sm"
                label={t('voice_processNow')}
                onPress={() => void stopRecording(false)}
                icon={<Square size={13} color={colors.onAccent} fill={colors.onAccent} />}
                accessibilityHint="Berhenti merekam lalu baca isinya"
              />
            </View>
          </View>
        </Card>
        {renderPermissionModal}
      </>
    );
  }

  if (phase.name === 'reading') {
    const isReceipt = phase.kind === 'receipt';
    const scanTop = scanLineAnim.interpolate({ inputRange: [0, 1], outputRange: [4, 74] });

    return (
      <>
        <Card style={styles.readingCard}>
          <View style={styles.readingRow}>
            {isReceipt && lastReceipt ? (
              <View style={styles.scanThumbWrap}>
                <Image
                  source={{ uri: lastReceipt.uri }}
                  resizeMode="cover"
                  style={[
                    styles.scanThumbImg,
                    lastReceipt.rotation ? { transform: [{ rotate: `${lastReceipt.rotation}deg` }] } : null,
                  ]}
                />
                {!reduceMotion && (
                  <Animated.View
                    pointerEvents="none"
                    style={[styles.scanLaser, { backgroundColor: colors.green, transform: [{ translateY: scanTop }] }]}
                  />
                )}
              </View>
            ) : (
              <View style={[styles.readingIcon, { backgroundColor: phase.local ? colors.greenBg : colors.accentSoft }]}>
                {isReceipt
                  ? <ScanLine size={22} color={phase.local ? colors.green : colors.accent} />
                  : <Mic size={22} color={colors.accent} />}
              </View>
            )}

            <View style={styles.flex}>
              <Text accessibilityLiveRegion="polite" style={[styles.readingTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
                {isReceipt
                  ? `Membaca nota…${phase.local && ocrProgress !== null ? ` ${ocrProgress}%` : ''}`
                  : 'Memproses suara…'}
              </Text>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {isReceipt
                  ? `${t('receipt_stepPrepare')} → ${t('receipt_stepRead')}`
                  : `${t('voice_stepPrepare')} → ${t('voice_stepAnalyze')}`}
              </Text>
              {isReceipt && phase.local && ocrProgress !== null && (
                <View style={[styles.progressTrack, { backgroundColor: colors.bgInput }]}>
                  <View style={[styles.progressFill, { width: `${Math.max(8, ocrProgress)}%`, backgroundColor: colors.green }]} />
                </View>
              )}
            </View>
            <ActivityIndicator color={phase.local ? colors.green : colors.accent} />
          </View>

          <ActionButton size="sm" variant="secondary" label={t('common_cancel')} onPress={cancelReading} />
        </Card>
        {renderPermissionModal}
      </>
    );
  }

  const errorBlock = phase.name === 'error' ? (
    <View style={styles.errorStack}>
      <InlineNotice message={phase.message} />
      {phase.kind === 'voice' && lastAudio && (
        <Card style={styles.recoveryCard}>
          <VoiceAudioPreview uri={lastAudio.uri} durationMs={lastAudio.durationMs} waveform={lastAudio.waveform} />
          <View style={styles.recordActions}>
            <View style={styles.flex}>
              <ActionButton
                size="sm"
                variant="secondary"
                label={t('voice_reRecord')}
                onPress={() => void startRecording(true)}
                icon={<RotateCcw size={15} color={colors.textPrimary} />}
              />
            </View>
            <View style={styles.flex}>
              <ActionButton
                size="sm"
                label={t('voice_retrySend')}
                onPress={retryLastAudio}
                icon={<RefreshCw size={15} color={colors.onAccent} />}
              />
            </View>
          </View>
        </Card>
      )}
      {phase.kind === 'receipt' && lastReceipt && (
        <View style={styles.recordActions}>
          <View style={styles.flex}>
            <ActionButton
              size="sm"
              variant="secondary"
              label={t('receipt_rotate')}
              onPress={() => {
                const rotated: ReceiptImage = { ...lastReceipt, rotation: nextRotationDeg(lastReceipt.rotation ?? 0) };
                setLastReceipt(rotated);
                void handleReceiptAsset(rotated);
              }}
              icon={<RotateCw size={15} color={colors.textPrimary} />}
            />
          </View>
          <View style={styles.flex}>
            <ActionButton
              size="sm"
              label={t('common_retry')}
              onPress={() => void handleReceiptAsset(lastReceipt)}
              icon={<RefreshCw size={15} color={colors.onAccent} />}
            />
          </View>
        </View>
      )}
    </View>
  ) : null;

  if (focusedMode === 'voice') {
    const disablePrimaryVoice = busy || (!hasLocalSpeech && quotaExhausted);
    return (
      <View style={styles.wrap}>
        {errorBlock}
        <Card style={styles.stageCard}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('capture_voice')}
            disabled={disablePrimaryVoice}
            onPress={() => { tapLight(); void startRecording(); }}
            style={({ pressed }) => [
              styles.heroMicPress,
              { opacity: disablePrimaryVoice ? 0.5 : 1, transform: [{ scale: pressed ? 0.95 : 1 }] },
            ]}
          >
            <View style={[styles.heroRing, { backgroundColor: colors.accentSoft }]}>
              <LinearGradient colors={[colors.gradient[0], colors.gradient[2]]} style={styles.heroMicCircle}>
                <Mic size={32} color="#FFFFFF" strokeWidth={2.2} />
              </LinearGradient>
            </View>
          </Pressable>

          <Text accessibilityRole="header" style={[styles.stageTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
            {t('voice_stageTitle')}
          </Text>
          <Text style={[styles.hint, styles.center, { color: colors.textSecondary }]}>
            {t('voice_stageSub')}
          </Text>

          <View style={styles.cuePillsRow}>
            {[t('voice_tipAmount'), t('voice_tipItem'), t('voice_tipWalletDate')].map((cue) => (
              <View key={cue} style={[styles.cuePill, { backgroundColor: colors.bgInput, borderColor: colors.border }]}>
                <Text style={[styles.cuePillText, { color: colors.accent, fontFamily: colors.fontSemibold }]}>{cue}</Text>
              </View>
            ))}
          </View>

          {quotaStatus && !hasLocalSpeech && (
            <View style={[styles.quotaPill, { backgroundColor: colors.bgInput }]}>
              <Text style={[styles.quotaText, { color: colors.textSecondary }]}>
                {t('qc_aiQuota', { left: quotaStatus.remaining, limit: quotaStatus.limit })}
              </Text>
            </View>
          )}

          <ActionButton
            label={t('voice_tapToSpeak')}
            disabled={disablePrimaryVoice}
            onPress={() => { tapLight(); void startRecording(); }}
            icon={<Mic size={18} color={colors.onAccent} />}
          />
        </Card>

        <View style={styles.examplesBox}>
          <Text style={[styles.examplesLabel, { color: colors.textSecondary, fontFamily: colors.fontSemibold }]}>
            {t('voice_examplesTitle')}
          </Text>
          <View style={styles.exampleChips}>
            {VOICE_EXAMPLES.map((example) => (
              <Pressable
                key={example}
                accessibilityRole="button"
                onPress={() => {
                  tapLight();
                  setSeedPhrase(example);
                  setTyping(true);
                }}
                style={({ pressed }) => [
                  styles.exampleChip,
                  { backgroundColor: pressed ? colors.accentSoft : colors.bgCard, borderColor: colors.border },
                ]}
              >
                <Sparkles size={13} color={colors.accent} />
                <Text style={[styles.exampleText, { color: colors.textPrimary, fontFamily: colors.fontMedium }]}>{example}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {typing || quotaExhausted ? (
          <Card style={styles.typing}>
            <Text style={[styles.typingTitle, { color: colors.textPrimary }]}>Tulis cepat dengan kalimat</Text>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>Mendukung format ringkas seperti 25rb, 18k, goceng, kemarin, & nama dompet.</Text>
            <PhraseDraft key={seedPhrase || 'empty'} initial={seedPhrase} onSubmit={readPhrase} categories={categories} wallets={wallets} formatNumber={formatNumber} />
          </Card>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setTyping(true)} style={styles.typeLink} hitSlop={8}>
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
        {renderPermissionModal}
      </View>
    );
  }

  if (focusedMode === 'receipt') {
    const disableReceiptPick = busy || (!LOCAL_OCR_SUPPORTED && quotaExhausted);
    return (
      <View style={styles.wrap}>
        {errorBlock}
        <Card style={styles.stageCard}>
          <View style={[styles.receiptFrameIcon, { backgroundColor: colors.greenBg, borderColor: colors.green }]}>
            <ScanLine size={30} color={colors.green} strokeWidth={2.2} />
          </View>
          <Text accessibilityRole="header" style={[styles.stageTitle, { color: colors.textPrimary, fontFamily: colors.fontBold }]}>
            {t('receipt_stageTitle')}
          </Text>
          <Text style={[styles.hint, styles.center, { color: colors.textSecondary }]}>
            {t('receipt_stageSub')}
          </Text>

          <View style={styles.cuePillsRow}>
            {[t('receipt_tipLight'), t('receipt_tipFlat'), t('receipt_tipTotal')].map((tip) => (
              <View key={tip} style={[styles.cuePill, { backgroundColor: colors.greenBg, borderColor: colors.green }]}>
                <Text style={[styles.cuePillText, { color: colors.green, fontFamily: colors.fontSemibold }]}>{tip}</Text>
              </View>
            ))}
          </View>

          <View style={styles.stageBtns}>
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
          </View>
        </Card>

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
        {renderPermissionModal}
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
      {errorBlock}
      {typing || quotaExhausted ? (
        <Card style={styles.typing}>
          <Text style={[styles.typingTitle, { color: colors.textPrimary }]}>Tulis cepat dengan kalimat</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>Mendukung format ringkas seperti 25rb, 18k, goceng, kemarin, & nama dompet.</Text>
          <PhraseDraft key={seedPhrase || 'empty'} initial={seedPhrase} onSubmit={readPhrase} categories={categories} wallets={wallets} formatNumber={formatNumber} />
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
      {renderPermissionModal}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  quotaPill: { alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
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
  typeLink: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', minHeight: 44, paddingHorizontal: 10 },
  typeLinkText: { fontFamily: fonts.semibold, fontSize: 13 },
  typing: { gap: 8 },
  typingTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  privacy: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  stageCard: { alignItems: 'center', gap: 12, paddingVertical: 20 },
  stageTitle: { fontSize: 17, textAlign: 'center' },
  stageBtns: { alignSelf: 'stretch', gap: 8, marginTop: 4 },
  heroMicPress: { alignItems: 'center', justifyContent: 'center' },
  heroRing: { width: 102, height: 102, borderRadius: 51, alignItems: 'center', justifyContent: 'center' },
  heroMicCircle: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  receiptFrameIcon: { width: 76, height: 76, borderRadius: 22, borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  examplesBox: { gap: 8 },
  examplesLabel: { fontSize: 12.5 },
  exampleChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  exampleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minHeight: 40,
    borderRadius: 999,
    borderWidth: 1,
  },
  exampleText: { fontSize: 12.5 },
  recording: { alignItems: 'center', gap: 10, paddingVertical: 18 },
  micStage: { width: 104, height: 104, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 78, height: 78, borderRadius: 39 },
  micBig: { width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center' },
  waveformStage: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 3,
    height: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  waveBar: {
    flex: 1,
    maxWidth: 5,
    borderRadius: 3,
  },
  pausedPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  silencePill: { alignSelf: 'stretch', paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.control },
  silenceText: { fontSize: 12.5, textAlign: 'center', lineHeight: 17 },
  cuePillsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  cuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  cuePillText: { fontSize: 12 },
  transcriptBox: { alignSelf: 'stretch', borderWidth: 1, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.medium, fontSize: 13.5, lineHeight: 19, minHeight: 54 },
  livePreview: { alignSelf: 'stretch', borderRadius: radius.control, paddingHorizontal: 10, paddingVertical: 6 },
  livePreviewText: { fontFamily: fonts.semibold, fontSize: 12.5 },
  timer: { fontFamily: fonts.display, fontSize: 30, fontVariant: ['tabular-nums'], letterSpacing: -0.5 },
  timerMax: { fontFamily: fonts.semibold, fontSize: 15 },
  hint: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18 },
  recordActions: { flexDirection: 'row', gap: 8, alignSelf: 'stretch', marginTop: 4 },
  readingCard: { gap: 12 },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72 },
  readingIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  scanThumbWrap: { width: 60, height: 82, borderRadius: 10, overflow: 'hidden', backgroundColor: '#0B0B14', position: 'relative' },
  scanThumbImg: { width: '100%', height: '100%' },
  scanLaser: { position: 'absolute', left: 0, right: 0, height: 3, opacity: 0.9 },
  progressTrack: { height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 6 },
  progressFill: { height: '100%', borderRadius: 3 },
  readingTitle: { fontFamily: fonts.bold, fontSize: 14.5 },
  cancelRead: { minHeight: 44, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cancelReadText: { fontFamily: fonts.semibold, fontSize: 13 },
  previewCard: { gap: 12 },
  previewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  previewStage: {
    width: '100%',
    height: 270,
    borderRadius: radius.control,
    overflow: 'hidden',
    backgroundColor: '#0B0B14',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  previewImage: { width: '100%', height: '100%' },
  zoomBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(11, 10, 32, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  zoomBadgeText: { color: '#FFFFFF', fontFamily: fonts.semibold, fontSize: 12 },
  previewTools: { flexDirection: 'row', gap: 8 },
  toolBtn: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 8,
    borderWidth: 1,
  },
  toolBtnText: { fontSize: 12 },
  errorStack: { gap: 8 },
  recoveryCard: { gap: 10 },
});
